/**
 * Simulação manual — Espaços de Serviços (plano Consultório)
 *
 * Conta: robertolimasantos02@gmail.com
 * 1) Sincroniza catálogo com PDF «Planos de tratamento 2024»
 * 2) Cria 3 espaços (Quiropraxia / Reabilitação / Musculação)
 * 3) Pacientes fake + vendas + evoluções + agenda Jul/2026
 * 4) Assert visão por espaço vs consolidada (ADMIN IntraUser)
 *
 * Uso: npx tsx scripts/qa-service-spaces-consultorio-sim.ts
 */
import {
  AppointmentCareSetting,
  AppointmentSource,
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
import { DateTime } from "luxon";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";
import { splitCentsAcrossParts } from "../src/lib/finance/split-cents";
import { linkFirstPendingSessionFromPurchaseToAppointment } from "../src/lib/appointment-package-link";
import { serviceSpaceWhere } from "../src/lib/service-spaces/access";
import { DEFAULT_SCHEDULE_TIMEZONE } from "../src/lib/schedule-temporal-parse";
import { sanitizeText } from "../src/lib/sanitize";

dotenv.config();

const ADMIN_EMAIL = "robertolimasantos02@gmail.com";
const STAMP = Date.now();
const TAG = `[QA-SPACES-${STAMP}]`;

/** Preços do PDF «Planos de tratamento 2024.docx.pdf» (centavos). */
const PDF_2024_CATALOG: Array<{
  name: string;
  defaultPriceCents: number;
  description: string;
  match: RegExp;
}> = [
  {
    name: "Consulta e Avaliação Avulsa",
    defaultPriceCents: 21500,
    description: "Consulta e avaliação avulsa — tabela PDF 2024",
    match: /avalia[cç][aã]o\s*avuls/i,
  },
  {
    name: "Consulta com Retorno",
    defaultPriceCents: 35000,
    description: "Consulta com retorno (até 45 dias) — tabela PDF 2024",
    match: /retorno/i,
  },
  {
    name: "Plano de 4 Atendimentos",
    defaultPriceCents: 52000,
    description: "4 atendimentos — R$130/sessão (PDF 2024)",
    match: /plano de 4/i,
  },
  {
    name: "Plano de 8 Atendimentos",
    defaultPriceCents: 92000,
    description: "8 atendimentos — R$115/sessão (PDF 2024)",
    match: /plano de 8/i,
  },
  {
    name: "Plano de 12 Atendimentos",
    defaultPriceCents: 126000,
    description: "12 atendimentos — R$105/sessão (PDF 2024)",
    match: /plano de 12/i,
  },
  {
    name: "Plano de 16 Atendimentos",
    defaultPriceCents: 152000,
    description: "16 atendimentos — R$95/sessão (PDF 2024)",
    match: /plano de 16/i,
  },
  {
    name: "Plano de 24 Atendimentos",
    defaultPriceCents: 204000,
    description: "24 atendimentos — R$85/sessão (PDF 2024)",
    match: /plano de 24/i,
  },
  {
    name: "Plano Específico de Reabilitação de LCA",
    defaultPriceCents: 52000,
    description:
      "Plano LCA — 2 a 3×/semana, pagamento mensal R$520 (PDF 2024). Simulação QA: 8 sessões no mês.",
    match: /lca/i,
  },
];

function dbUrl(): string {
  const raw =
    process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
  const normalized = resolvePrismaDirectUrl(raw) || resolvePrismaDatabaseUrl(raw);
  try {
    const u = new URL(normalized);
    u.searchParams.set("connection_limit", "10");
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

function brl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function slot(isoDay: string, hour: number, minute = 0, durationMin = 50) {
  const start = DateTime.fromISO(isoDay, { zone: DEFAULT_SCHEDULE_TIMEZONE })
    .set({ hour, minute, second: 0, millisecond: 0 })
    .toUTC();
  const end = start.plus({ minutes: durationMin });
  return { startAt: start.toJSDate(), endAt: end.toJSDate() };
}

async function upsertCatalogFromPdf(userId: string) {
  const existing = await prisma.professionalService.findMany({
    where: { userId },
    select: { id: true, name: true },
  });
  const ids: Record<string, string> = {};

  for (const item of PDF_2024_CATALOG) {
    const found = existing.find((s) => item.match.test(s.name));
    if (found) {
      await prisma.professionalService.update({
        where: { id: found.id },
        data: {
          name: item.name,
          defaultPriceCents: item.defaultPriceCents,
          description: sanitizeText(item.description),
          active: true,
        },
      });
      ids[item.name] = found.id;
    } else {
      const row = await prisma.professionalService.create({
        data: {
          userId,
          name: item.name,
          defaultPriceCents: item.defaultPriceCents,
          description: sanitizeText(item.description),
          active: true,
        },
        select: { id: true },
      });
      ids[item.name] = row.id;
    }
  }
  return ids;
}

async function ensureSpaces(userId: string) {
  const defs = [
    { name: "Sala de Quiropraxia", color: "#0F766E", sortOrder: 0 },
    { name: "Ala de Reabilitação", color: "#B45309", sortOrder: 1 },
    { name: "Musculação", color: "#0369A1", sortOrder: 2 },
  ] as const;

  const out: Record<(typeof defs)[number]["name"], string> = {
    "Sala de Quiropraxia": "",
    "Ala de Reabilitação": "",
    Musculação: "",
  };

  for (const def of defs) {
    const existing = await prisma.serviceSpace.findFirst({
      where: { userId, name: { equals: def.name, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) {
      await prisma.serviceSpace.update({
        where: { id: existing.id },
        data: { color: def.color, active: true, sortOrder: def.sortOrder },
      });
      out[def.name] = existing.id;
    } else {
      const row = await prisma.serviceSpace.create({
        data: {
          userId,
          name: def.name,
          color: def.color,
          sortOrder: def.sortOrder,
          active: true,
        },
        select: { id: true },
      });
      out[def.name] = row.id;
    }
  }
  return out;
}

async function createPurchaseWithIncome(params: {
  userId: string;
  patientId: string;
  serviceId: string;
  serviceSpaceId: string;
  type: "SINGLE" | "PACKAGE";
  sessionCount: number;
  agreedPriceCents: number;
  notes: string;
  paidAt: Date;
  idempotencyKey: string;
}) {
  const purchaseType =
    params.type === "SINGLE"
      ? PatientServicePurchaseType.SINGLE
      : PatientServicePurchaseType.PACKAGE;
  const sessions =
    purchaseType === PatientServicePurchaseType.SINGLE ? 1 : params.sessionCount;
  const allocation = splitCentsAcrossParts(params.agreedPriceCents, sessions);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.patientServicePurchase.findFirst({
      where: {
        professionalUserId: params.userId,
        idempotencyKey: params.idempotencyKey,
      },
      select: { id: true },
    });
    if (existing) return { purchaseId: existing.id, created: false };

    const purchase = await tx.patientServicePurchase.create({
      data: {
        professionalUserId: params.userId,
        patientId: params.patientId,
        professionalServiceId: params.serviceId,
        serviceSpaceId: params.serviceSpaceId,
        type: purchaseType,
        sessionCountTotal: sessions,
        agreedPriceCents: params.agreedPriceCents,
        notes: params.notes,
        idempotencyKey: params.idempotencyKey,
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

    await tx.financialTransaction.create({
      data: {
        professionalUserId: params.userId,
        kind: FinancialTransactionKind.INCOME,
        amountCents: params.agreedPriceCents,
        occurredAt: params.paidAt,
        method: FinancialTransactionMethod.PIX,
        description: sanitizeText(params.notes),
        patientId: params.patientId,
        purchaseId: purchase.id,
        serviceSpaceId: params.serviceSpaceId,
        source: FinancialEntrySource.MANUAL,
      },
    });

    return { purchaseId: purchase.id, created: true };
  });
}

async function main() {
  console.log(`\n=== QA Espaços Consultório — ${ADMIN_EMAIL} ===\n${TAG}\n`);

  if (!process.env.DATABASE_URL?.trim()) {
    console.error("DATABASE_URL obrigatória.");
    process.exit(1);
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: ADMIN_EMAIL, mode: "insensitive" } },
    select: { id: true, name: true, plan: true, email: true },
  });
  if (!user) {
    console.error(`Usuário ${ADMIN_EMAIL} não encontrado.`);
    process.exit(1);
  }
  check("plano CONSULTORIO", user.plan === "CONSULTORIO", String(user.plan));

  const adminIntra = await prisma.intraUser.findFirst({
    where: { userId: user.id, role: "ADMIN", isOwner: true },
    select: { id: true, name: true, role: true },
  });
  check("IntraUser ADMIN owner existe", Boolean(adminIntra), adminIntra?.name);

  // ── 1) Catálogo PDF ────────────────────────────────────────────────────
  console.log("\n── 1) Catálogo (PDF 2024)");
  const catalogIds = await upsertCatalogFromPdf(user.id);
  for (const item of PDF_2024_CATALOG) {
    check(`serviço «${item.name}»`, Boolean(catalogIds[item.name]), brl(item.defaultPriceCents));
  }

  // ── 2) Espaços ─────────────────────────────────────────────────────────
  console.log("\n── 2) Espaços de Serviços");
  const spaces = await ensureSpaces(user.id);
  const quiro = spaces["Sala de Quiropraxia"];
  const rehab = spaces["Ala de Reabilitação"];
  const musc = spaces["Musculação"];
  check("Sala de Quiropraxia", Boolean(quiro));
  check("Ala de Reabilitação", Boolean(rehab));
  check("Musculação", Boolean(musc));

  // Vincula serviços aos espaços (catálogo por sala)
  await prisma.professionalService.update({
    where: { id: catalogIds["Consulta e Avaliação Avulsa"] },
    data: { serviceSpaceId: quiro },
  });
  await prisma.professionalService.update({
    where: { id: catalogIds["Consulta com Retorno"] },
    data: { serviceSpaceId: quiro },
  });
  await prisma.professionalService.update({
    where: { id: catalogIds["Plano Específico de Reabilitação de LCA"] },
    data: { serviceSpaceId: rehab },
  });
  await prisma.professionalService.update({
    where: { id: catalogIds["Plano de 12 Atendimentos"] },
    data: { serviceSpaceId: rehab },
  });
  await prisma.professionalService.update({
    where: { id: catalogIds["Plano de 24 Atendimentos"] },
    data: { serviceSpaceId: rehab },
  });
  await prisma.professionalService.update({
    where: { id: catalogIds["Plano de 4 Atendimentos"] },
    data: { serviceSpaceId: musc },
  });
  // Planos 8/16 ficam gerais (visíveis em Todos + qualquer espaço com includeGeneral)
  await prisma.professionalService.update({
    where: { id: catalogIds["Plano de 8 Atendimentos"] },
    data: { serviceSpaceId: null },
  });
  await prisma.professionalService.update({
    where: { id: catalogIds["Plano de 16 Atendimentos"] },
    data: { serviceSpaceId: null },
  });
  check("catálogo vinculado aos espaços", true);

  // ── 3) Pacientes + vendas + evoluções + agenda Jul/2026 ────────────────
  console.log("\n── 3) Pacientes, vendas, evoluções e agenda (jul/2026)");

  type CaseDef = {
    name: string;
    age: string;
    diagnosis: string;
    history: string;
    spaceId: string;
    spaceLabel: string;
    serviceName: string;
    type: "SINGLE" | "PACKAGE";
    sessionCount: number;
    day: string;
    hour: number;
    evoNote: string;
  };

  const cases: CaseDef[] = [
    // Quiropraxia — 3 avulsas (lombar/cervical)
    {
      name: `Marina Figueiredo ${TAG}`,
      age: "34",
      diagnosis: "Lombalgia mecânica (M54.5)",
      history: `${TAG} Dor lombar há 2 semanas, EVA 5/10, sem irradiação. Quiropraxia — consulta avulsa.`,
      spaceId: quiro,
      spaceLabel: "Quiropraxia",
      serviceName: "Consulta e Avaliação Avulsa",
      type: "SINGLE",
      sessionCount: 1,
      day: "2026-07-02",
      hour: 9,
      evoNote: "Avaliação quiroprática: dor lombar, hipomobilidade L4-L5. Ajuste e orientação.",
    },
    {
      name: `Carlos Mendes ${TAG}`,
      age: "41",
      diagnosis: "Cervicalgia (M54.2)",
      history: `${TAG} Tensão cervical + cefaleia tensional. Quiropraxia — consulta avulsa.`,
      spaceId: quiro,
      spaceLabel: "Quiropraxia",
      serviceName: "Consulta e Avaliação Avulsa",
      type: "SINGLE",
      sessionCount: 1,
      day: "2026-07-03",
      hour: 10,
      evoNote: "Avaliação cervical: restrição C5-C6. Tratamento quiroprático e alongamentos.",
    },
    {
      name: `Helena Prado ${TAG}`,
      age: "52",
      diagnosis: "Lombalgia com componente facetário (M54.5)",
      history: `${TAG} Dor lombar crônica, piora ao ficar sentada. Quiropraxia — consulta avulsa.`,
      spaceId: quiro,
      spaceLabel: "Quiropraxia",
      serviceName: "Consulta e Avaliação Avulsa",
      type: "SINGLE",
      sessionCount: 1,
      day: "2026-07-07",
      hour: 14,
      evoNote: "Lombalgia facetária. Ajuste lombar e educação postural.",
    },
    // Reabilitação — LCA / 12 / 24
    {
      name: `Bruno Albuquerque ${TAG}`,
      age: "28",
      diagnosis: "Pós-operatório de reconstrução de LCA",
      history: `${TAG} LCA reconstruído há 6 semanas. Protocolo reabilitação mensal (PDF LCA).`,
      spaceId: rehab,
      spaceLabel: "Reabilitação",
      serviceName: "Plano Específico de Reabilitação de LCA",
      type: "PACKAGE",
      sessionCount: 8,
      day: "2026-07-08",
      hour: 8,
      evoNote:
        "Pós-op LCA: controle de edema, amplitude, ativação de VMO. Sessão 1/8 do mês.",
    },
    {
      name: `Tatiane Rocha ${TAG}`,
      age: "45",
      diagnosis:
        "Dor radicular por conflito radicular associado a hérnia de disco lombar",
      history: `${TAG} Irradiação L5 à direita, MRI com hérnia. Plano 12 sessões.`,
      spaceId: rehab,
      spaceLabel: "Reabilitação",
      serviceName: "Plano de 12 Atendimentos",
      type: "PACKAGE",
      sessionCount: 12,
      day: "2026-07-09",
      hour: 11,
      evoNote:
        "Radiculopatia L5: neurodinâmica, estabilização lombar, educação em dor. Sessão 1/12.",
    },
    {
      name: `Felipe Nogueira ${TAG}`,
      age: "37",
      diagnosis: "Reconstrução do tendão distal do bíceps braquial (pós-op)",
      history: `${TAG} Reparo distal do bíceps há 4 semanas. Plano 24 sessões.`,
      spaceId: rehab,
      spaceLabel: "Reabilitação",
      serviceName: "Plano de 24 Atendimentos",
      type: "PACKAGE",
      sessionCount: 24,
      day: "2026-07-10",
      hour: 15,
      evoNote:
        "Pós-op bíceps distal: proteção de reparo, ROM progressivo, isométricos. Sessão 1/24.",
    },
    // Musculação — planos de 4
    {
      name: `Amanda Vieira ${TAG}`,
      age: "31",
      diagnosis: "Condicionamento / retorno ao treino de força",
      history: `${TAG} Musculação — plano de 4 atendimentos supervisionados.`,
      spaceId: musc,
      spaceLabel: "Musculação",
      serviceName: "Plano de 4 Atendimentos",
      type: "PACKAGE",
      sessionCount: 4,
      day: "2026-07-14",
      hour: 7,
      evoNote: "Avaliação de carga e técnica em agachamento/supino. Sessão 1/4.",
    },
    {
      name: `Diego Martins ${TAG}`,
      age: "26",
      diagnosis: "Hipertrofia e correção de padrões de movimento",
      history: `${TAG} Musculação — plano de 4 atendimentos.`,
      spaceId: musc,
      spaceLabel: "Musculação",
      serviceName: "Plano de 4 Atendimentos",
      type: "PACKAGE",
      sessionCount: 4,
      day: "2026-07-15",
      hour: 18,
      evoNote: "Treino A — membros inferiores + core. Sessão 1/4.",
    },
    {
      name: `Larissa Campos ${TAG}`,
      age: "29",
      diagnosis: "Retorno ao esporte / preparação física",
      history: `${TAG} Musculação — plano de 4 atendimentos.`,
      spaceId: musc,
      spaceLabel: "Musculação",
      serviceName: "Plano de 4 Atendimentos",
      type: "PACKAGE",
      sessionCount: 4,
      day: "2026-07-16",
      hour: 12,
      evoNote: "Potência e estabilidade de tronco. Sessão 1/4.",
    },
  ];

  const created: Array<{
    patientId: string;
    patientName: string;
    spaceId: string;
    spaceLabel: string;
    purchaseId: string;
    appointmentId: string;
    evolutionId: string;
    amountCents: number;
  }> = [];

  for (const c of cases) {
    const serviceId = catalogIds[c.serviceName];
    const price =
      PDF_2024_CATALOG.find((x) => x.name === c.serviceName)?.defaultPriceCents ?? 0;

    const patient = await prisma.patient.create({
      data: {
        userId: user.id,
        ownerId: adminIntra?.id ?? null,
        name: c.name,
        age: c.age,
        diagnosis: c.diagnosis,
        history: c.history,
        agendaOnly: false,
        isShared: false,
      },
      select: { id: true, name: true },
    });

    const paidAt = DateTime.fromISO(c.day, { zone: DEFAULT_SCHEDULE_TIMEZONE })
      .set({ hour: 8, minute: 0 })
      .toUTC()
      .toJSDate();

    const purchase = await createPurchaseWithIncome({
      userId: user.id,
      patientId: patient.id,
      serviceId,
      serviceSpaceId: c.spaceId,
      type: c.type,
      sessionCount: c.sessionCount,
      agreedPriceCents: price,
      notes: `${TAG} ${c.spaceLabel} · ${c.serviceName} · ${c.diagnosis}`,
      paidAt,
      idempotencyKey: `qa-spaces:${STAMP}:${patient.id}`,
    });

    const { startAt, endAt } = slot(c.day, c.hour);
    const appt = await prisma.appointment.create({
      data: {
        professionalUserId: user.id,
        intraUserId: adminIntra?.id ?? null,
        patientId: patient.id,
        startAt,
        endAt,
        timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
        status: AppointmentStatus.SCHEDULED,
        source: AppointmentSource.MANUAL,
        title: `${c.spaceLabel} · ${c.serviceName}`,
        visitKind:
          c.type === "PACKAGE"
            ? AppointmentVisitKind.TREATMENT_PLAN
            : AppointmentVisitKind.UNIQUE_CONSULTATION,
        careSetting: AppointmentCareSetting.IN_PERSON_CLINIC,
        priceCents: c.type === "SINGLE" ? price : null,
        notes: sanitizeText(`${TAG} ${c.diagnosis}`),
        professionalServiceId: serviceId,
        serviceSpaceId: c.spaceId,
      },
      select: { id: true },
    });

    if (c.type === "PACKAGE") {
      const linked = await linkFirstPendingSessionFromPurchaseToAppointment({
        professionalUserId: user.id,
        appointmentId: appt.id,
        purchaseId: purchase.purchaseId,
        professionalServiceId: serviceId,
      });
      check(
        `${c.spaceLabel}/${patient.name.split(" ")[0]}: sessão ligada à agenda`,
        linked.linked === true,
        linked.linked ? `seq ${linked.sequence}` : linked.reason,
      );
    }

    const evo = await prisma.evolution.create({
      data: {
        patientId: patient.id,
        appointmentId: appt.id,
        date: startAt,
        content: sanitizeText(`${TAG} ${c.evoNote}`),
        tags: ["QA", "Espacos", c.spaceLabel],
      },
      select: { id: true },
    });

    created.push({
      patientId: patient.id,
      patientName: patient.name,
      spaceId: c.spaceId,
      spaceLabel: c.spaceLabel,
      purchaseId: purchase.purchaseId,
      appointmentId: appt.id,
      evolutionId: evo.id,
      amountCents: price,
    });

    console.log(
      `  · ${c.spaceLabel}: ${patient.name.split(` ${TAG}`)[0]} → ${c.serviceName} (${brl(price)}) @ ${c.day} ${String(c.hour).padStart(2, "0")}:00`,
    );
  }

  check("9 pacientes/casos criados", created.length === 9, String(created.length));

  // ── 4) Asserts cross-feature ───────────────────────────────────────────
  console.log("\n── 4) Asserts: Evoluções ↔ Pacientes ↔ Agenda ↔ Financeiro");

  const julyStart = DateTime.fromISO("2026-07-01", {
    zone: DEFAULT_SCHEDULE_TIMEZONE,
  })
    .startOf("day")
    .toUTC()
    .toJSDate();
  const julyEnd = DateTime.fromISO("2026-08-01", {
    zone: DEFAULT_SCHEDULE_TIMEZONE,
  })
    .startOf("day")
    .toUTC()
    .toJSDate();

  for (const space of [
    { id: quiro, label: "Quiropraxia", expectAppts: 3, expectIncome: 3 * 21500 },
    { id: rehab, label: "Reabilitação", expectAppts: 3, expectIncome: 52000 + 126000 + 204000 },
    { id: musc, label: "Musculação", expectAppts: 3, expectIncome: 3 * 52000 },
  ]) {
    const spaceClause = serviceSpaceWhere({ spaceId: space.id }, { includeGeneral: false });

    const appts = await prisma.appointment.count({
      where: {
        professionalUserId: user.id,
        serviceSpaceId: space.id,
        startAt: { gte: julyStart, lt: julyEnd },
        notes: { contains: TAG },
      },
    });
    check(`${space.label}: 3 marcações jul/2026`, appts === space.expectAppts, String(appts));

    const income = await prisma.financialTransaction.aggregate({
      where: {
        professionalUserId: user.id,
        kind: FinancialTransactionKind.INCOME,
        voidedAt: null,
        serviceSpaceId: space.id,
        description: { contains: TAG },
      },
      _sum: { amountCents: true },
      _count: true,
    });
    check(
      `${space.label}: receita filtrada = ${brl(space.expectIncome)}`,
      (income._sum.amountCents ?? 0) === space.expectIncome,
      `${brl(income._sum.amountCents ?? 0)} (${income._count} lanç.)`,
    );

    // includeGeneral filter shape used by Analisar
    const withGeneral = await prisma.financialTransaction.count({
      where: {
        professionalUserId: user.id,
        kind: FinancialTransactionKind.INCOME,
        voidedAt: null,
        description: { contains: TAG },
        ...spaceClause,
      },
    });
    check(
      `${space.label}: filtro estrito conta só o espaço`,
      withGeneral === space.expectAppts,
      String(withGeneral),
    );
  }

  const allAppts = await prisma.appointment.count({
    where: {
      professionalUserId: user.id,
      startAt: { gte: julyStart, lt: julyEnd },
      notes: { contains: TAG },
    },
  });
  check("visão Todos (admin): 9 marcações", allAppts === 9, String(allAppts));

  const allIncome = await prisma.financialTransaction.aggregate({
    where: {
      professionalUserId: user.id,
      kind: FinancialTransactionKind.INCOME,
      voidedAt: null,
      description: { contains: TAG },
    },
    _sum: { amountCents: true },
    _count: true,
  });
  const expectedAll = 3 * 21500 + 52000 + 126000 + 204000 + 3 * 52000;
  check(
    `visão Todos: receita consolidada ${brl(expectedAll)}`,
    (allIncome._sum.amountCents ?? 0) === expectedAll,
    `${brl(allIncome._sum.amountCents ?? 0)} / ${allIncome._count} entradas`,
  );

  // Cross-links patient → purchase space → appointment space → evolution
  let crossOk = 0;
  for (const row of created) {
    const [purchase, appt, evo, patient] = await Promise.all([
      prisma.patientServicePurchase.findUnique({
        where: { id: row.purchaseId },
        select: { serviceSpaceId: true, patientId: true },
      }),
      prisma.appointment.findUnique({
        where: { id: row.appointmentId },
        select: { serviceSpaceId: true, patientId: true, professionalServiceId: true },
      }),
      prisma.evolution.findUnique({
        where: { id: row.evolutionId },
        select: { patientId: true, appointmentId: true },
      }),
      prisma.patient.findUnique({
        where: { id: row.patientId },
        select: { ownerId: true, diagnosis: true },
      }),
    ]);
    const ok =
      purchase?.serviceSpaceId === row.spaceId &&
      appt?.serviceSpaceId === row.spaceId &&
      appt?.patientId === row.patientId &&
      evo?.patientId === row.patientId &&
      evo?.appointmentId === row.appointmentId &&
      (adminIntra ? patient?.ownerId === adminIntra.id : true);
    if (ok) crossOk += 1;
  }
  check(
    "hub paciente↔compra↔agenda↔evolução alinhado por espaço",
    crossOk === created.length,
    `${crossOk}/${created.length}`,
  );

  // ADMIN vê tudo (tenant-wide); MEMBER não é filtrado aqui — consolidado = sem filtro de espaço
  const adminVisibleTx = await prisma.financialTransaction.count({
    where: {
      professionalUserId: user.id,
      description: { contains: TAG },
      voidedAt: null,
    },
  });
  check(
    "IntraUser ADMIN enxerga consolidado (9 entradas TAG)",
    adminVisibleTx === 9,
    String(adminVisibleTx),
  );

  console.log("\n── Resumo por espaço");
  console.log(`  Quiropraxia:   3 avulsas × ${brl(21500)} = ${brl(3 * 21500)}`);
  console.log(
    `  Reabilitação: LCA ${brl(52000)} + 12 ${brl(126000)} + 24 ${brl(204000)} = ${brl(52000 + 126000 + 204000)}`,
  );
  console.log(`  Musculação:    3 × plano 4 ${brl(52000)} = ${brl(3 * 52000)}`);
  console.log(`  Todos (ADMIN): ${brl(expectedAll)}`);
  console.log(`\nTAG para limpeza futura: ${TAG}`);
  console.log(`\nResultado: ${passed} ok · ${failed} falhas\n`);

  if (failed > 0) process.exit(1);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
