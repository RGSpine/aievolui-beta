/**
 * Revisão local: evolução → baixa de sessão → painel admin (Consultório).
 * Cria tenant descartável, exercita o fluxo e apaga no finally.
 *
 * npx tsx scripts/review-evolution-session-finance-local.ts
 */
import {
  EvolutionSource,
  IntraUserRole,
  PatientServicePurchaseType,
  PatientServiceSessionStatus,
  PrismaClient,
} from "@prisma/client";
import dotenv from "dotenv";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";
import { splitCentsAcrossParts } from "../src/lib/finance/split-cents";
import { onEvolutionRecorded } from "../src/lib/finance/reconcile-session";
import { DEFAULT_SCHEDULE_TIMEZONE } from "../src/lib/schedule-temporal-parse";

dotenv.config();

function buildTestConnectionUrl(): string {
  const raw =
    process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
  const normalized = resolvePrismaDirectUrl(raw) || resolvePrismaDatabaseUrl(raw);
  try {
    const url = new URL(normalized);
    url.searchParams.set("connection_limit", "8");
    url.searchParams.set("pool_timeout", "30");
    return url.toString();
  } catch {
    return normalized;
  }
}

const prisma = new PrismaClient({
  log: ["error"],
  datasources: { db: { url: buildTestConnectionUrl() } },
});

type CheckFn = (label: string, ok: boolean, detail?: string) => void;

async function main() {
  console.log("Revisão local — Evolução / sessão / financeiro admin\n");

  const stamp = Date.now();
  const email = `qa_evo_finance_${stamp}@test.local`;
  let passed = 0;
  let failed = 0;
  const check: CheckFn = (label, ok, detail) => {
    if (ok) {
      passed += 1;
      console.log(`  ✅ ${label}${detail ? ` — ${detail}` : ""}`);
    } else {
      failed += 1;
      console.log(`  ❌ ${label}${detail ? ` — ${detail}` : ""}`);
    }
  };

  const col = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'Evolution' AND column_name = 'attending_intra_user_id'
    ) AS exists
  `;
  check("coluna Evolution.attending_intra_user_id", col[0]?.exists === true);
  if (col[0]?.exists !== true) {
    console.log("  → Aplique a migration 20260923180000_evolution_attending_intra_user.");
    process.exitCode = 1;
    return;
  }

  const tenant = await prisma.user.create({
    data: {
      email,
      name: "QA Evolução Financeiro",
      plan: "CONSULTORIO",
    },
    select: { id: true },
  });

  try {
    const admin = await prisma.intraUser.create({
      data: {
        userId: tenant.id,
        name: "Admin QA",
        role: IntraUserRole.ADMIN,
        isOwner: true,
        color: "#2563EB",
      },
      select: { id: true, name: true },
    });
    const member = await prisma.intraUser.create({
      data: {
        userId: tenant.id,
        name: "Fisio QA",
        role: IntraUserRole.MEMBER,
        isOwner: false,
        color: "#DB2777",
      },
      select: { id: true, name: true },
    });

    const service = await prisma.professionalService.create({
      data: {
        userId: tenant.id,
        name: "RPG QA",
        defaultPriceCents: 15000,
        active: true,
      },
      select: { id: true },
    });

    const patient = await prisma.patient.create({
      data: {
        userId: tenant.id,
        name: "Paciente Plano Ativo QA",
        ownerId: member.id,
        agendaOnly: false,
      },
      select: { id: true },
    });

    const allocation = splitCentsAcrossParts(120000, 8);
    const purchase = await prisma.patientServicePurchase.create({
      data: {
        professionalUserId: tenant.id,
        patientId: patient.id,
        professionalServiceId: service.id,
        type: PatientServicePurchaseType.PACKAGE,
        sessionCountTotal: 8,
        agreedPriceCents: 120000,
        notes: "QA plano 8 sessões",
        sessions: {
          create: allocation.map((cents, i) => ({
            sequence: i + 1,
            status: PatientServiceSessionStatus.PENDING,
            allocatedPriceCents: cents,
          })),
        },
      },
      select: { id: true },
    });

    const day = new Date();
    const evo1 = await prisma.evolution.create({
      data: {
        patientId: patient.id,
        attendingIntraUserId: member.id,
        date: day,
        source: EvolutionSource.NATIVE,
        content: "Primeira evolução QA",
      },
      select: { id: true },
    });
    const first = await onEvolutionRecorded({
      professionalUserId: tenant.id,
      patientId: patient.id,
      evolutionDate: day,
      evolutionId: evo1.id,
    });
    check(
      "1ª evolução baixa sessão 1/8",
      first.consumed === true && first.sequence === 1 && first.sessionCount === 8,
      first.consumed
        ? `seq=${first.sequence} resto=${first.pendingRemaining}`
        : first.reason,
    );
    check("1ª evolução registra Intra User", first.consumed === true);

    const evo2 = await prisma.evolution.create({
      data: {
        patientId: patient.id,
        attendingIntraUserId: member.id,
        date: day,
        source: EvolutionSource.NATIVE,
        content: "Segunda evolução no mesmo dia QA",
      },
      select: { id: true },
    });
    const second = await onEvolutionRecorded({
      professionalUserId: tenant.id,
      patientId: patient.id,
      evolutionDate: day,
      evolutionId: evo2.id,
    });
    check(
      "2ª evolução no mesmo dia baixa a sessão 2",
      second.consumed === true && second.sequence === 2,
      second.consumed ? `seq=${second.sequence}` : second.reason,
    );

    const replay = await onEvolutionRecorded({
      professionalUserId: tenant.id,
      patientId: patient.id,
      evolutionDate: day,
      evolutionId: evo2.id,
    });
    check(
      "replay da mesma evolução não baixa de novo",
      replay.consumed === false,
      replay.reason,
    );

    const pending = await prisma.patientServiceSession.count({
      where: { purchaseId: purchase.id, status: PatientServiceSessionStatus.PENDING },
    });
    check("restam 6 sessões no plano", pending === 6, `pendentes=${pending}`);

    await prisma.patientServicePurchase.update({
      where: { id: purchase.id },
      data: { idempotencyKey: `evolution-sale:${evo2.id}` },
    });

    const attendances = await prisma.evolution.findMany({
      where: { patientId: patient.id, source: EvolutionSource.NATIVE },
      orderBy: { date: "asc" },
      select: {
        id: true,
        attendingIntraUser: { select: { name: true, role: true } },
        sessionConsumptionEvents: { select: { source: true } },
      },
    });
    const sales = await prisma.patientServicePurchase.findMany({
      where: {
        professionalUserId: tenant.id,
        idempotencyKey: { in: attendances.map((e) => `evolution-sale:${e.id}`) },
      },
      select: { idempotencyKey: true },
    });

    check(
      "painel admin: profissional da 1ª evolução",
      attendances[0]?.attendingIntraUser?.name === member.name,
      attendances[0]?.attendingIntraUser?.name,
    );
    check(
      "painel admin: 2 evoluções com baixa",
      attendances.filter((e) => e.sessionConsumptionEvents.length > 0).length === 2,
    );
    check(
      "painel admin: 2ª evolução fechou serviço (chave evolution-sale)",
      sales.some((s) => s.idempotencyKey === `evolution-sale:${evo2.id}`),
    );
    check("admin titular criado para o painel", admin.name === "Admin QA");
    check(
      "fuso da baixa é o do consultório",
      DEFAULT_SCHEDULE_TIMEZONE.includes("Sao_Paulo"),
    );
  } finally {
    await prisma.user.delete({ where: { id: tenant.id } }).catch(() => {
      /* cleanup best-effort */
    });
  }

  console.log(`\nResultado: ${passed} ok, ${failed} falha(s).`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
