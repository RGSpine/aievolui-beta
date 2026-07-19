/**
 * QA — Fluxo unificado: venda/pacote → paciente → agenda → consumo → anti-duplicação.
 *
 * Ordem:
 * 1. Venda/pacote ao paciente
 * 2. Vínculo com a Agenda
 * 3. Baixa/consumo de sessão
 * 4. Tentativas duplicadas entre todas as vias
 *
 * Uso: npx tsx scripts/test-finance-patient-agenda-flow.ts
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
import { runAppointmentCompletionFinanceEffects } from "../src/lib/finance/appointment-income";
import { tryConsumePendingSessionForPatient } from "../src/lib/finance/reconcile-session";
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

async function createPackagePurchase(params: {
  userId: string;
  patientId: string;
  serviceId: string;
  agreedPriceCents: number;
  sessionCount: number;
  idempotencyKey?: string;
  originAppointmentId?: string;
  registerIncomePayment?: boolean;
  paymentMethod?: FinancialTransactionMethod;
  paymentOccurredAt?: Date;
}): Promise<{ purchaseId: string; created: boolean }> {
  const {
    userId,
    patientId,
    serviceId,
    agreedPriceCents,
    sessionCount,
    idempotencyKey,
    originAppointmentId,
    registerIncomePayment = true,
    paymentMethod = FinancialTransactionMethod.PIX,
    paymentOccurredAt = new Date(),
  } = params;

  return prisma.$transaction(async (tx) => {
    const existing =
      idempotencyKey || originAppointmentId
        ? await tx.patientServicePurchase.findFirst({
            where: {
              professionalUserId: userId,
              OR: [
                ...(idempotencyKey ? [{ idempotencyKey }] : []),
                ...(originAppointmentId ? [{ originAppointmentId }] : []),
              ],
            },
            select: {
              id: true,
              patientId: true,
              professionalServiceId: true,
              type: true,
              sessionCountTotal: true,
              agreedPriceCents: true,
              transactions: {
                where: { kind: FinancialTransactionKind.INCOME },
                select: { amountCents: true, method: true, occurredAt: true },
                take: 1,
              },
            },
          })
        : null;

    if (existing) {
      const same =
        existing.patientId === patientId &&
        existing.professionalServiceId === serviceId &&
        existing.type === PatientServicePurchaseType.PACKAGE &&
        existing.sessionCountTotal === sessionCount &&
        existing.agreedPriceCents === agreedPriceCents &&
        Boolean(existing.transactions.length) === Boolean(registerIncomePayment);
      if (!same) {
        throw new Error("A chave desta operação já foi usada em outra venda.");
      }
      return { purchaseId: existing.id, created: false };
    }

    const allocation = splitCentsAcrossParts(agreedPriceCents, sessionCount);
    const purchase = await tx.patientServicePurchase.create({
      data: {
        professionalUserId: userId,
        patientId,
        professionalServiceId: serviceId,
        idempotencyKey: idempotencyKey ?? null,
        originAppointmentId: originAppointmentId ?? null,
        type: PatientServicePurchaseType.PACKAGE,
        sessionCountTotal: sessionCount,
        agreedPriceCents,
        notes: "QA pacote",
      },
      select: { id: true },
    });

    for (let seq = 0; seq < sessionCount; seq += 1) {
      await tx.patientServiceSession.create({
        data: {
          purchaseId: purchase.id,
          sequence: seq + 1,
          status: PatientServiceSessionStatus.PENDING,
          allocatedPriceCents: allocation[seq] ?? 0,
        },
      });
    }

    if (registerIncomePayment) {
      await tx.financialTransaction.create({
        data: {
          professionalUserId: userId,
          patientId,
          purchaseId: purchase.id,
          kind: FinancialTransactionKind.INCOME,
          amountCents: agreedPriceCents,
          occurredAt: paymentOccurredAt,
          method: paymentMethod,
          description: "Recebimento pacote QA",
          source: FinancialEntrySource.MANUAL,
        },
      });
    }

    return { purchaseId: purchase.id, created: true };
  });
}

async function main() {
  console.log("QA — Venda → Paciente → Agenda → Consumo → Anti-duplicação\n");

  const stamp = Date.now();
  const email = `qa_finance_flow_${stamp}@test.local`;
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

  const tenant = await prisma.user.create({
    data: {
      email,
      name: "QA Fluxo Financeiro",
      plan: "CONSULTORIO",
    },
    select: { id: true },
  });

  try {
    const service = await prisma.professionalService.create({
      data: {
        userId: tenant.id,
        name: "Fisioterapia clínica",
        description: "Sessão individual",
        defaultPriceCents: 18000,
        active: true,
      },
      select: { id: true, name: true, defaultPriceCents: true },
    });

    const patient = await prisma.patient.create({
      data: {
        userId: tenant.id,
        name: "Paciente QA Fluxo",
        age: "34",
        agendaOnly: false,
        isShared: false,
      },
      select: { id: true, name: true },
    });

    // ── 1. Venda/pacote → paciente ──────────────────────────────────────
    console.log("── 1. Venda/pacote → paciente");
    const packageKey = `qa-patient-sale:${stamp}`;
    const packagePrice = 150000; // R$ 1.500,00
    const sessionCount = 10;

    const sale1 = await createPackagePurchase({
      userId: tenant.id,
      patientId: patient.id,
      serviceId: service.id,
      agreedPriceCents: packagePrice,
      sessionCount,
      idempotencyKey: packageKey,
      registerIncomePayment: true,
      paymentOccurredAt: new Date("2026-07-19T15:00:00.000Z"),
    });
    check("pacote criado", sale1.created, `purchaseId=${sale1.purchaseId}`);

    const purchase = await prisma.patientServicePurchase.findUnique({
      where: { id: sale1.purchaseId },
      include: {
        sessions: { orderBy: { sequence: "asc" } },
        transactions: { where: { kind: FinancialTransactionKind.INCOME } },
        service: { select: { name: true } },
      },
    });
    check(
      "compra vinculada ao paciente e serviço",
      Boolean(purchase) &&
        purchase!.patientId === patient.id &&
        purchase!.professionalServiceId === service.id &&
        purchase!.service.name === "Fisioterapia clínica",
    );
    check(
      "10 sessões PENDING geradas",
      purchase?.sessions.length === 10 &&
        purchase.sessions.every((s) => s.status === PatientServiceSessionStatus.PENDING),
      `count=${purchase?.sessions.length ?? 0}`,
    );
    check(
      "entrada no caixa vinculada à compra",
      purchase?.transactions.length === 1 &&
        purchase.transactions[0]!.amountCents === packagePrice &&
        purchase.transactions[0]!.patientId === patient.id,
      `tx=${purchase?.transactions[0]?.amountCents ?? "none"}`,
    );

    const listedForPatient = await prisma.patientServicePurchase.count({
      where: { professionalUserId: tenant.id, patientId: patient.id },
    });
    check("histórico do paciente registra a compra", listedForPatient === 1);

    // ── 2. Vínculo com a Agenda ─────────────────────────────────────────
    console.log("\n── 2. Vínculo com a Agenda");
    const startAt = new Date("2026-07-20T13:00:00.000Z");
    const endAt = new Date("2026-07-20T14:00:00.000Z");
    const appointment = await prisma.appointment.create({
      data: {
        professionalUserId: tenant.id,
        patientId: patient.id,
        startAt,
        endAt,
        timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
        status: AppointmentStatus.SCHEDULED,
        visitKind: AppointmentVisitKind.UNIQUE_CONSULTATION,
        title: "QA Fisioterapia",
        professionalServiceId: service.id,
      },
      select: { id: true },
    });

    const link = await linkFirstPendingSessionFromPurchaseToAppointment({
      professionalUserId: tenant.id,
      appointmentId: appointment.id,
      purchaseId: sale1.purchaseId,
      professionalServiceId: service.id,
    });
    check(
      "1ª sessão pendente vinculada à marcação",
      link.linked === true && link.linked && link.sequence === 1,
      link.linked ? `sessionId=${link.sessionId}` : link.reason,
    );

    const apptAfterLink = await prisma.appointment.findUnique({
      where: { id: appointment.id },
      select: {
        visitKind: true,
        patientServiceSessionId: true,
        professionalServiceId: true,
        priceCents: true,
      },
    });
    check(
      "marcação virou TREATMENT_PLAN com sessão/preço",
      apptAfterLink?.visitKind === AppointmentVisitKind.TREATMENT_PLAN &&
        apptAfterLink.patientServiceSessionId ===
          (link.linked ? link.sessionId : null) &&
        apptAfterLink.professionalServiceId === service.id &&
        (apptAfterLink.priceCents ?? 0) > 0,
      `price=${apptAfterLink?.priceCents ?? "null"}`,
    );

    const linkedAgain = await linkFirstPendingSessionFromPurchaseToAppointment({
      professionalUserId: tenant.id,
      appointmentId: appointment.id,
      purchaseId: sale1.purchaseId,
      professionalServiceId: service.id,
    });
    check(
      "segundo vínculo na mesma marcação bloqueado",
      linkedAgain.linked === false,
      linkedAgain.linked ? "linked unexpectedly" : linkedAgain.reason,
    );

    // ── 3. Baixa/consumo de sessão ──────────────────────────────────────
    console.log("\n── 3. Baixa/consumo de sessão");
    await prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: AppointmentStatus.COMPLETED },
    });

    const effects = await runAppointmentCompletionFinanceEffects({
      id: appointment.id,
      patientId: patient.id,
      professionalUserId: tenant.id,
      startAt,
      timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
      patientServiceSessionId: apptAfterLink?.patientServiceSessionId ?? null,
    });
    check("sessão consumida ao concluir agenda", effects.sessionConsumed === true);
    check(
      "receita avulsa NÃO criada (pacote já pago)",
      effects.incomeRegistered === false,
      `incomeRegistered=${effects.incomeRegistered}`,
    );

    const consumedSession = await prisma.patientServiceSession.findUnique({
      where: { id: apptAfterLink!.patientServiceSessionId! },
      select: { status: true, sequence: true, consumptions: { select: { id: true, source: true, appointmentId: true } } },
    });
    check(
      "sessão #1 = CONSUMED com evento APPOINTMENT_COMPLETED",
      consumedSession?.status === PatientServiceSessionStatus.CONSUMED &&
        consumedSession.consumptions.length === 1 &&
        consumedSession.consumptions[0]!.source ===
          SessionConsumptionSource.APPOINTMENT_COMPLETED &&
        consumedSession.consumptions[0]!.appointmentId === appointment.id,
      `seq=${consumedSession?.sequence} events=${consumedSession?.consumptions.length ?? 0}`,
    );

    const pendingLeft = await prisma.patientServiceSession.count({
      where: {
        purchaseId: sale1.purchaseId,
        status: PatientServiceSessionStatus.PENDING,
      },
    });
    check("restam 9 sessões pendentes no pacote", pendingLeft === 9, `pending=${pendingLeft}`);

    // ── 4. Tentativas duplicadas entre todas as vias ────────────────────
    console.log("\n── 4. Tentativas duplicadas entre todas as vias");

    // 4a. Mesma chave de venda (ficha/financeiro)
    const saleRetry = await createPackagePurchase({
      userId: tenant.id,
      patientId: patient.id,
      serviceId: service.id,
      agreedPriceCents: packagePrice,
      sessionCount,
      idempotencyKey: packageKey,
      registerIncomePayment: true,
      paymentOccurredAt: new Date("2026-07-19T15:00:00.000Z"),
    });
    check(
      "retry com mesma idempotencyKey reutiliza a compra",
      saleRetry.created === false && saleRetry.purchaseId === sale1.purchaseId,
      `purchaseId=${saleRetry.purchaseId}`,
    );

    // 4b. Venda originada na agenda (originAppointmentId)
    const agendaSaleKey = `agenda-sale:${appointment.id}:package`;
    const agendaSale = await createPackagePurchase({
      userId: tenant.id,
      patientId: patient.id,
      serviceId: service.id,
      agreedPriceCents: packagePrice,
      sessionCount,
      idempotencyKey: agendaSaleKey,
      originAppointmentId: appointment.id,
      registerIncomePayment: true,
      paymentOccurredAt: startAt,
    });
    check("venda via agenda criada (originAppointmentId)", agendaSale.created === true);

    const agendaSaleRetry = await createPackagePurchase({
      userId: tenant.id,
      patientId: patient.id,
      serviceId: service.id,
      agreedPriceCents: packagePrice,
      sessionCount,
      idempotencyKey: agendaSaleKey,
      originAppointmentId: appointment.id,
      registerIncomePayment: true,
      paymentOccurredAt: startAt,
    });
    check(
      "retry agenda (mesmo slot) não duplica venda",
      agendaSaleRetry.created === false &&
        agendaSaleRetry.purchaseId === agendaSale.purchaseId,
    );

    const purchasesForAppt = await prisma.patientServicePurchase.count({
      where: { originAppointmentId: appointment.id },
    });
    check("apenas 1 compra com originAppointmentId do slot", purchasesForAppt === 1);

    // 4c. Segunda conclusão / consumo pela agenda
    const effectsAgain = await runAppointmentCompletionFinanceEffects({
      id: appointment.id,
      patientId: patient.id,
      professionalUserId: tenant.id,
      startAt,
      timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
      patientServiceSessionId: apptAfterLink?.patientServiceSessionId ?? null,
    });
    check(
      "segunda conclusão não consome outra sessão",
      effectsAgain.sessionConsumed === false,
      `reason path ok; consumed=${effectsAgain.sessionConsumed}`,
    );

    // 4d. Consumo pela via Evolução no mesmo dia civil
    const fakeEvolutionId = `evo_qa_${stamp}`;
    // SessionConsumptionEvent.evolutionId é FK; usamos tryConsume sem evolutionId real
    // mas com appointmentId diferente — ainda bloqueado pelo mesmo dia.
    const appt2 = await prisma.appointment.create({
      data: {
        professionalUserId: tenant.id,
        patientId: patient.id,
        startAt: new Date("2026-07-20T15:00:00.000Z"),
        endAt: new Date("2026-07-20T16:00:00.000Z"),
        timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
        status: AppointmentStatus.COMPLETED,
        visitKind: AppointmentVisitKind.TREATMENT_PLAN,
        title: "QA 2ª tentativa mesmo dia",
      },
      select: { id: true },
    });

    const sameDayConsume = await tryConsumePendingSessionForPatient({
      professionalUserId: tenant.id,
      patientId: patient.id,
      anchorUtc: new Date("2026-07-20T15:00:00.000Z"),
      calendarTimezone: DEFAULT_SCHEDULE_TIMEZONE,
      source: SessionConsumptionSource.APPOINTMENT_COMPLETED,
      appointmentId: appt2.id,
    });
    check(
      "segundo consumo automático no mesmo dia civil bloqueado",
      sameDayConsume.consumed === false,
      sameDayConsume.consumed ? "consumed unexpectedly" : sameDayConsume.reason,
    );
    void fakeEvolutionId;

    // 4e. Unicidade de SessionConsumptionEvent.sessionId
    let uniqueSessionOk = false;
    try {
      await prisma.sessionConsumptionEvent.create({
        data: {
          professionalUserId: tenant.id,
          patientId: patient.id,
          sessionId: apptAfterLink!.patientServiceSessionId!,
          source: SessionConsumptionSource.MANUAL,
          consumedAtAnchor: new Date(),
          calendarDayLocal: "2026-07-21",
        },
      });
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : null;
      uniqueSessionOk = code === "P2002";
    }
    check(
      "banco rejeita 2º evento na mesma sessão (P2002)",
      uniqueSessionOk,
    );

    // 4f. Totais finais — sem explosão de caixa/sessões
    const totalPurchases = await prisma.patientServicePurchase.count({
      where: { professionalUserId: tenant.id, patientId: patient.id },
    });
    const totalIncome = await prisma.financialTransaction.count({
      where: {
        professionalUserId: tenant.id,
        patientId: patient.id,
        kind: FinancialTransactionKind.INCOME,
      },
    });
    const totalConsumed = await prisma.patientServiceSession.count({
      where: {
        purchase: { professionalUserId: tenant.id, patientId: patient.id },
        status: PatientServiceSessionStatus.CONSUMED,
      },
    });
    const totalEvents = await prisma.sessionConsumptionEvent.count({
      where: { professionalUserId: tenant.id, patientId: patient.id },
    });

    check(
      "totais finais coerentes (2 compras, 2 receitas, 1 sessão consumida, 1 evento)",
      totalPurchases === 2 &&
        totalIncome === 2 &&
        totalConsumed === 1 &&
        totalEvents === 1,
      `purchases=${totalPurchases} income=${totalIncome} consumed=${totalConsumed} events=${totalEvents}`,
    );
  } catch (error) {
    failed += 1;
    console.error("\n  ❌ Erro inesperado:", error);
  } finally {
    // Cascade: User → Patient/Service/Appointment/Purchase/Sessions/Tx
    await prisma.user.delete({ where: { id: tenant.id } }).catch(() => undefined);
    await prisma.$disconnect();
  }

  console.log(
    failed === 0
      ? `\n=== RESULTADO: PASSOU (${passed} checks) ===`
      : `\n=== RESULTADO: FALHOU (${failed} falhas / ${passed} ok) ===`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
