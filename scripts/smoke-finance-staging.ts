/**
 * Smoke staging — Consultório Financeiro
 *
 * Fluxo:
 * 1. Venda (compra + INCOME no caixa)
 * 2. Marcação na Agenda ligada à sessão
 * 3. COMPLETED → efeitos financeiros (sem duplicar receita)
 * 4. Assert caixa
 * 5. (Opcional) NFS-e se FINANCE_SMOKE_NFSE=1
 *
 * Uso:
 *   npx tsx scripts/smoke-finance-staging.ts
 *   FINANCE_SMOKE_NFSE=1 npx tsx scripts/smoke-finance-staging.ts
 */
import {
  AppointmentStatus,
  AppointmentVisitKind,
  FinancialEntrySource,
  FinancialTransactionKind,
  FinancialTransactionMethod,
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
import { linkFirstPendingSessionFromPurchaseToAppointment } from "../src/lib/appointment-package-link";
import { runAppointmentCompletionFinanceEffects } from "../src/lib/finance/appointment-income";
import { buildNfseEmitPayload } from "../src/lib/fiscal/build-nfse-payload";
import { isNotaasConfigured } from "../src/lib/fiscal/providers/notaas";
import { DEFAULT_SCHEDULE_TIMEZONE } from "../src/lib/schedule-temporal-parse";

dotenv.config();

const STAMP = Date.now();

function dbUrl(): string {
  const raw =
    process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
  const normalized = resolvePrismaDirectUrl(raw) || resolvePrismaDatabaseUrl(raw);
  try {
    const u = new URL(normalized);
    u.searchParams.set("connection_limit", "8");
    return u.toString();
  } catch {
    return normalized;
  }
}

const prisma = new PrismaClient({
  log: ["error"],
  datasources: { db: { url: dbUrl() } },
});

let passed = 0;
let failed = 0;

function check(label: string, ok: boolean, detail?: string) {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  console.log("\n=== Smoke staging — venda → agenda → COMPLETED → caixa ===\n");

  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL obrigatória.");
    process.exit(1);
  }

  const email = `smoke-finance-${STAMP}@aievolui.test`;
  const user = await prisma.user.create({
    data: {
      email,
      name: "Smoke Finance",
      plan: "PRO",
      fiscalRegime: "PJ_SIMPLES",
      professionalCnpj: "11222333000181",
      nfseServiceCode: "04.04",
      nfseIssAliquotaPercent: 2,
      profession: "Fisioterapeuta",
    },
    select: { id: true },
  });

  const patient = await prisma.patient.create({
    data: {
      userId: user.id,
      name: "Paciente Smoke",
      cpf: "52998224725",
      fiscalDataConsentAt: new Date(),
    },
    select: { id: true, name: true, cpf: true },
  });

  const service = await prisma.professionalService.create({
    data: {
      userId: user.id,
      name: `Smoke Fisio ${STAMP}`,
      defaultPriceCents: 18000,
      active: true,
    },
    select: { id: true },
  });

  try {
    const priceCents = 18000;
    const allocation = splitCentsAcrossParts(priceCents, 1);
    const purchase = await prisma.$transaction(async (tx) => {
      const p = await tx.patientServicePurchase.create({
        data: {
          professionalUserId: user.id,
          patientId: patient.id,
          professionalServiceId: service.id,
          type: PatientServicePurchaseType.SINGLE,
          sessionCountTotal: 1,
          agreedPriceCents: priceCents,
          idempotencyKey: `smoke-sale-${STAMP}`,
          sessions: {
            create: [
              {
                sequence: 1,
                status: PatientServiceSessionStatus.PENDING,
                allocatedPriceCents: allocation[0]!,
              },
            ],
          },
        },
        select: { id: true },
      });
      await tx.financialTransaction.create({
        data: {
          professionalUserId: user.id,
          kind: FinancialTransactionKind.INCOME,
          amountCents: priceCents,
          occurredAt: new Date(),
          method: FinancialTransactionMethod.PIX,
          description: "Smoke — venda",
          patientId: patient.id,
          purchaseId: p.id,
          source: FinancialEntrySource.MANUAL,
        },
      });
      return p;
    });
    check("1. venda + INCOME no caixa", Boolean(purchase.id));

    const incomeBefore = await prisma.financialTransaction.count({
      where: {
        professionalUserId: user.id,
        kind: FinancialTransactionKind.INCOME,
        voidedAt: null,
      },
    });
    check("1b. exactamente 1 receita activa", incomeBefore === 1, `n=${incomeBefore}`);

    const startAt = new Date();
    const endAt = new Date(startAt.getTime() + 60 * 60 * 1000);
    const appt = await prisma.appointment.create({
      data: {
        professionalUserId: user.id,
        patientId: patient.id,
        startAt,
        endAt,
        timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
        status: AppointmentStatus.SCHEDULED,
        visitKind: AppointmentVisitKind.TREATMENT_PLAN,
        professionalServiceId: service.id,
        title: "Smoke sessão",
      },
      select: { id: true },
    });

    const link = await linkFirstPendingSessionFromPurchaseToAppointment({
      professionalUserId: user.id,
      appointmentId: appt.id,
      purchaseId: purchase.id,
      professionalServiceId: service.id,
    });
    check(
      "2. sessão ligada à marcação",
      link.linked === true,
      link.linked ? `session=${link.sessionId}` : link.reason,
    );

    await prisma.appointment.update({
      where: { id: appt.id },
      data: { status: AppointmentStatus.COMPLETED },
    });
    const effects = await runAppointmentCompletionFinanceEffects({
      id: appt.id,
      patientId: patient.id,
      professionalUserId: user.id,
      startAt,
      timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
      patientServiceSessionId: link.linked ? link.sessionId : null,
    });
    check(
      "3. sessão consumida no COMPLETED",
      effects.sessionConsumed === true,
      `sessionConsumed=${effects.sessionConsumed} incomeRegistered=${effects.incomeRegistered}`,
    );
    check(
      "3b. não duplica receita no COMPLETED (já paga na venda)",
      effects.incomeRegistered === false,
    );

    const incomeAfter = await prisma.financialTransaction.count({
      where: {
        professionalUserId: user.id,
        kind: FinancialTransactionKind.INCOME,
        voidedAt: null,
      },
    });
    check("4. caixa ainda com 1 receita", incomeAfter === 1, `n=${incomeAfter}`);

    const wantNfse = process.env.FINANCE_SMOKE_NFSE === "1";
    if (!wantNfse) {
      check("5. NFS-e opcional omitida (FINANCE_SMOKE_NFSE≠1)", true);
    } else if (!isNotaasConfigured()) {
      check("5. NFS-e pedida mas NOTAAS_API_KEY ausente — skip ok", true);
    } else {
      try {
        const payload = buildNfseEmitPayload({
          patientName: patient.name,
          patientCpf: patient.cpf!,
          amountCents: priceCents,
          description: "Smoke NFS-e",
          profession: "Fisioterapeuta",
          nfseServiceCode: "04.04",
          nfseIssAliquotaPercent: 2,
        });
        check(
          "5. payload NFS-e válido",
          payload.valores.total === 180 && payload.tomador.cpf === "52998224725",
        );
        if (process.env.FINANCE_SMOKE_NFSE_LIVE === "1") {
          const { notaasProvider } = await import("../src/lib/fiscal/providers/notaas");
          const emit = await notaasProvider.emitNfse(payload, `smoke_${STAMP}`);
          check("5b. POST /emitir live", Boolean(emit.externalInvoiceId), emit.externalInvoiceId);
        } else {
          check("5b. POST live omitido (FINANCE_SMOKE_NFSE_LIVE≠1)", true);
        }
      } catch (e) {
        check("5. NFS-e", false, e instanceof Error ? e.message : String(e));
      }
    }

    console.log(`\n═══ Resultado: ${passed} ok · ${failed} falhas ═══`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await prisma.financialTransaction.deleteMany({ where: { professionalUserId: user.id } });
    await prisma.sessionConsumptionEvent.deleteMany({ where: { professionalUserId: user.id } });
    await prisma.appointment.deleteMany({ where: { professionalUserId: user.id } });
    await prisma.patientServiceSession.deleteMany({
      where: { purchase: { professionalUserId: user.id } },
    });
    await prisma.patientServicePurchase.deleteMany({
      where: { professionalUserId: user.id },
    });
    await prisma.professionalService.deleteMany({ where: { userId: user.id } });
    await prisma.patient.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    await prisma.$disconnect();
  }
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
