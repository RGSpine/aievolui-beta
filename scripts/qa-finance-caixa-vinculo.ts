/**
 * QA — Vínculo Serviços/Fiscal ↔ Agenda ↔ Entradas do Consultório Financeiro
 *
 * Valida:
 * 1. Venda pacote na agenda → INCOME com purchaseId (caixa)
 * 2. COMPLETED TREATMENT_PLAN → consome sessão, NÃO duplica receita
 * 3. Venda avulsa na agenda → INCOME
 * 4. COMPLETED consulta com preço → INCOME com appointmentId
 * 5. Compra sem registerIncomePayment → venda sem entrada (gap documentado / pendente)
 * 6. Compra com registerIncomePayment → entrada no extrato
 * 7. hasFinanceIncome equivalente (tx appointment OU purchase income)
 *
 * Uso: npx tsx scripts/qa-finance-caixa-vinculo.ts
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
  SessionConsumptionSource,
} from "@prisma/client";
import dotenv from "dotenv";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";
import { splitCentsAcrossParts } from "../src/lib/finance/split-cents";
import { linkFirstPendingSessionFromPurchaseToAppointment } from "../src/lib/appointment-package-link";
import {
  registerAppointmentCashIncome,
  runAppointmentCompletionFinanceEffects,
} from "../src/lib/finance/appointment-income";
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

type Check = (label: string, ok: boolean, detail?: string) => void;

async function createPurchase(params: {
  userId: string;
  patientId: string;
  serviceId: string;
  type: "SINGLE" | "PACKAGE";
  sessions: number;
  priceCents: number;
  registerIncome: boolean;
  idempotencyKey: string;
  originAppointmentId?: string;
  occurredAt?: Date;
}): Promise<string> {
  const purchaseType =
    params.type === "SINGLE"
      ? PatientServicePurchaseType.SINGLE
      : PatientServicePurchaseType.PACKAGE;
  const n = purchaseType === PatientServicePurchaseType.SINGLE ? 1 : params.sessions;
  const allocation = splitCentsAcrossParts(params.priceCents, n);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.patientServicePurchase.findFirst({
      where: {
        professionalUserId: params.userId,
        idempotencyKey: params.idempotencyKey,
      },
      select: { id: true },
    });
    if (existing) return existing.id;

    const purchase = await tx.patientServicePurchase.create({
      data: {
        professionalUserId: params.userId,
        patientId: params.patientId,
        professionalServiceId: params.serviceId,
        idempotencyKey: params.idempotencyKey,
        originAppointmentId: params.originAppointmentId ?? null,
        type: purchaseType,
        sessionCountTotal: n,
        agreedPriceCents: params.priceCents,
        notes: `QA caixa ${STAMP}`,
      },
      select: { id: true },
    });

    for (let i = 0; i < n; i++) {
      await tx.patientServiceSession.create({
        data: {
          purchaseId: purchase.id,
          sequence: i + 1,
          status: PatientServiceSessionStatus.PENDING,
          allocatedPriceCents: allocation[i] ?? 0,
        },
      });
    }

    if (params.registerIncome) {
      await tx.financialTransaction.create({
        data: {
          professionalUserId: params.userId,
          patientId: params.patientId,
          purchaseId: purchase.id,
          kind: FinancialTransactionKind.INCOME,
          amountCents: params.priceCents,
          occurredAt: params.occurredAt ?? new Date(),
          method: FinancialTransactionMethod.PIX,
          description: "QA receita vinculada à compra",
          source: FinancialEntrySource.MANUAL,
        },
      });
    }

    return purchase.id;
  });
}

function computeHasFinanceIncome(row: {
  financialTransaction: { id: string } | null;
  originatedPurchase: { transactions: { id: string }[] } | null;
}): boolean {
  return (
    Boolean(row.financialTransaction) ||
    Boolean(row.originatedPurchase?.transactions.length)
  );
}

async function main() {
  console.log(`QA Caixa ↔ Agenda ↔ Serviços/Fiscal [${STAMP}]\n`);
  let passed = 0;
  let failed = 0;
  const check: Check = (label, ok, detail) => {
    if (ok) {
      passed += 1;
      console.log(`  ✅ ${label}${detail ? ` — ${detail}` : ""}`);
    } else {
      failed += 1;
      console.log(`  ❌ ${label}${detail ? ` — ${detail}` : ""}`);
    }
  };

  const email = `qa_caixa_${STAMP}@test.local`;
  const user = await prisma.user.create({
    data: { email, name: "QA Caixa Vínculo", plan: "CONSULTORIO" },
    select: { id: true },
  });

  try {
    const service = await prisma.professionalService.create({
      data: {
        userId: user.id,
        name: "Fisio QA",
        defaultPriceCents: 18000,
        active: true,
      },
      select: { id: true },
    });
    const patient = await prisma.patient.create({
      data: {
        userId: user.id,
        name: "Paciente QA Caixa",
        age: "30",
        agendaOnly: false,
        isShared: false,
      },
      select: { id: true },
    });

    // ── 1. Pacote com receita (estilo Agenda package_sale) ───────────────
    console.log("── 1. Pacote pago → entrada no caixa (purchaseId)");
    const pkgPrice = 150000;
    const apptPkg = await prisma.appointment.create({
      data: {
        professionalUserId: user.id,
        patientId: patient.id,
        startAt: new Date("2026-08-01T13:00:00.000Z"),
        endAt: new Date("2026-08-01T14:00:00.000Z"),
        timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
        status: AppointmentStatus.SCHEDULED,
        visitKind: AppointmentVisitKind.UNIQUE_CONSULTATION,
        professionalServiceId: service.id,
        priceCents: 18000,
        title: "QA pacote",
      },
      select: { id: true },
    });

    const purchasePkg = await createPurchase({
      userId: user.id,
      patientId: patient.id,
      serviceId: service.id,
      type: "PACKAGE",
      sessions: 10,
      priceCents: pkgPrice,
      registerIncome: true,
      idempotencyKey: `agenda-sale:${apptPkg.id}:package`,
      originAppointmentId: apptPkg.id,
      occurredAt: new Date("2026-08-01T13:00:00.000Z"),
    });

    const incomeOnPurchase = await prisma.financialTransaction.findFirst({
      where: {
        purchaseId: purchasePkg,
        kind: FinancialTransactionKind.INCOME,
      },
      select: { id: true, amountCents: true, appointmentId: true },
    });
    check(
      "entrada ligada à compra (não à marcação)",
      incomeOnPurchase?.amountCents === pkgPrice &&
        incomeOnPurchase.appointmentId == null,
      `amount=${incomeOnPurchase?.amountCents}`,
    );

    const link = await linkFirstPendingSessionFromPurchaseToAppointment({
      professionalUserId: user.id,
      appointmentId: apptPkg.id,
      purchaseId: purchasePkg,
      professionalServiceId: service.id,
    });
    check("1ª sessão ligada à marcação", link.linked === true);

    // hasFinanceIncome após venda de pacote
    const apptView = await prisma.appointment.findUniqueOrThrow({
      where: { id: apptPkg.id },
      select: {
        financialTransaction: { select: { id: true } },
        originatedPurchase: {
          select: {
            transactions: {
              where: { kind: FinancialTransactionKind.INCOME },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });
    check(
      "hasFinanceIncome=true via originatedPurchase (não só financialTransaction)",
      computeHasFinanceIncome(apptView) === true &&
        apptView.financialTransaction == null,
    );

    // ── 2. COMPLETED TREATMENT_PLAN — sem receita duplicada ─────────────
    console.log("\n── 2. COMPLETED TREATMENT_PLAN → sessão sim, receita não");
    await prisma.appointment.update({
      where: { id: apptPkg.id },
      data: { status: AppointmentStatus.COMPLETED },
    });
    const effects = await runAppointmentCompletionFinanceEffects({
      id: apptPkg.id,
      patientId: patient.id,
      professionalUserId: user.id,
      startAt: new Date("2026-08-01T13:00:00.000Z"),
      timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
      patientServiceSessionId: link.linked ? link.sessionId : null,
    });
    check("sessão consumida", effects.sessionConsumed === true);
    check("receita NÃO duplicada no COMPLETED", effects.incomeRegistered === false);

    const incomeCount = await prisma.financialTransaction.count({
      where: {
        professionalUserId: user.id,
        patientId: patient.id,
        kind: FinancialTransactionKind.INCOME,
      },
    });
    check("ainda 1 única entrada no caixa", incomeCount === 1, `count=${incomeCount}`);

    // ── 3. Consulta avulsa COMPLETED com preço → entrada appointmentId ──
    console.log("\n── 3. Consulta avulsa COMPLETED → entrada (appointmentId)");
    const apptCash = await prisma.appointment.create({
      data: {
        professionalUserId: user.id,
        patientId: patient.id,
        startAt: new Date("2026-08-02T15:00:00.000Z"),
        endAt: new Date("2026-08-02T16:00:00.000Z"),
        timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
        status: AppointmentStatus.COMPLETED,
        visitKind: AppointmentVisitKind.UNIQUE_CONSULTATION,
        professionalServiceId: service.id,
        priceCents: 22000,
        title: "QA avulsa",
      },
      select: { id: true },
    });
    const cash = await registerAppointmentCashIncome(user.id, apptCash.id, {
      paymentMethod: FinancialTransactionMethod.PIX,
    });
    check("entrada registrada na conclusão", cash.registered === true);
    if (cash.registered) {
      const tx = await prisma.financialTransaction.findUnique({
        where: { id: cash.transactionId },
        select: { appointmentId: true, purchaseId: true, amountCents: true, source: true },
      });
      check(
        "entrada ligada à marcação (source AGENDA)",
        tx?.appointmentId === apptCash.id &&
          tx.purchaseId == null &&
          tx.amountCents === 22000 &&
          tx.source === FinancialEntrySource.AGENDA,
      );
    }

    // ── 4. Evolução-style: venda SEM pagamento ─────────────────────────
    console.log("\n── 4. Venda sem registerIncome (estilo evolução antiga)");
    const unpaid = await createPurchase({
      userId: user.id,
      patientId: patient.id,
      serviceId: service.id,
      type: "SINGLE",
      sessions: 1,
      priceCents: 18000,
      registerIncome: false,
      idempotencyKey: `evolution-sale:fake-${STAMP}`,
    });
    const unpaidIncome = await prisma.financialTransaction.count({
      where: { purchaseId: unpaid, kind: FinancialTransactionKind.INCOME },
    });
    check(
      "compra existe sem entrada (pagamento pendente)",
      unpaidIncome === 0,
      "esperado até registrar pagamento",
    );

    // ── 5. Evolução-style: venda COM pagamento ─────────────────────────
    console.log("\n── 5. Venda com registerIncome (estilo evolução corrigida)");
    const paid = await createPurchase({
      userId: user.id,
      patientId: patient.id,
      serviceId: service.id,
      type: "PACKAGE",
      sessions: 4,
      priceCents: 60000,
      registerIncome: true,
      idempotencyKey: `evolution-sale:paid-${STAMP}`,
      occurredAt: new Date("2026-08-03T12:00:00.000Z"),
    });
    const paidIncome = await prisma.financialTransaction.findFirst({
      where: { purchaseId: paid, kind: FinancialTransactionKind.INCOME },
      select: { amountCents: true, patientId: true },
    });
    check(
      "entrada no caixa ligada à compra da evolução",
      paidIncome?.amountCents === 60000 && paidIncome.patientId === patient.id,
    );

    // Extrato agregado
    const ledger = await prisma.financialTransaction.findMany({
      where: {
        professionalUserId: user.id,
        kind: FinancialTransactionKind.INCOME,
      },
      select: { amountCents: true, purchaseId: true, appointmentId: true },
    });
    const sum = ledger.reduce((a, t) => a + t.amountCents, 0);
    check(
      "caixa soma pacote+avulsa+evolução paga (150k+22k+60k)",
      sum === 150000 + 22000 + 60000,
      `sum=${sum} txs=${ledger.length}`,
    );
    check(
      "venda unpaid NÃO entra no caixa",
      !ledger.some((t) => t.purchaseId === unpaid),
    );

    console.log(`\n═══ Resultado: ${passed} ok · ${failed} falhas ═══`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await prisma.financialTransaction.deleteMany({
      where: { professionalUserId: user.id },
    });
    await prisma.sessionConsumptionEvent.deleteMany({
      where: { professionalUserId: user.id },
    });
    await prisma.appointment.deleteMany({
      where: { professionalUserId: user.id },
    });
    await prisma.patientServiceSession.deleteMany({
      where: { purchase: { professionalUserId: user.id } },
    });
    await prisma.patientServicePurchase.deleteMany({
      where: { professionalUserId: user.id },
    });
    await prisma.professionalService.deleteMany({ where: { userId: user.id } });
    await prisma.patient.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
