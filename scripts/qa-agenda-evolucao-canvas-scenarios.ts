/**
 * QA — Cenários do canvas Agenda ↔ Evolução ↔ Sessões
 * Perfil: robertoguanaes@gmail.com
 *
 * Cenários:
 * A) Paciente novo + plano (Almir Cavasco)
 * B) Paciente antigo com pacote + novo plano na evolução (Rogério Vieira) — P0
 * C) Paciente novo + consulta avulsa (Cristine Almeida)
 * D) Paciente antigo + consulta avulsa (Rogério Vieira)
 * E) Evoluir do slot da Agenda (Almir — TREATMENT_PLAN)
 * P2) Venda via evolutionId de evolução com appointmentId deve ser bloqueada
 *
 * Uso: npx tsx scripts/qa-agenda-evolucao-canvas-scenarios.ts
 */
import {
  AppointmentStatus,
  AppointmentVisitKind,
  FinancialTransactionKind,
  PatientServicePurchaseType,
  PatientServiceSessionStatus,
  Prisma,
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
import {
  onEvolutionRecorded,
  reorderPurchaseSessionsChronologically,
} from "../src/lib/finance/reconcile-session";
import { DEFAULT_SCHEDULE_TIMEZONE } from "../src/lib/schedule-temporal-parse";
import { DateTime } from "luxon";

dotenv.config();

const ADMIN_EMAIL = "robertoguanaes@gmail.com";
const STAMP = Date.now();
const TAG = `[QA-CANVAS-${STAMP}]`;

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

function noonOn(isoDay: string): Date {
  return new Date(`${isoDay}T12:00:00`);
}

/** Espelha a guarda P2 de createPatientPurchase (evolution com appointment). */
async function assertEvolutionAllowsStandalonePurchase(params: {
  userId: string;
  patientId: string;
  evolutionId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const evo = await prisma.evolution.findFirst({
    where: {
      id: params.evolutionId,
      patientId: params.patientId,
      patient: { userId: params.userId },
    },
    select: { id: true, appointmentId: true },
  });
  if (!evo) return { ok: false, error: "Evolução não encontrada." };
  if (evo.appointmentId) {
    return {
      ok: false,
      error:
        "Esta evolução veio da Agenda. O serviço, a receita e a baixa de sessão são tratados pela marcação vinculada — não é permitido criar outra venda aqui.",
    };
  }
  return { ok: true };
}

async function createPurchaseLikeEvolution(params: {
  userId: string;
  patientId: string;
  serviceId: string;
  type: "SINGLE" | "PACKAGE";
  sessionCount: number;
  agreedPriceCents: number;
  evolutionId: string;
  consumeFirstSessionAt?: Date;
  notes: string;
}): Promise<{ purchaseId: string; firstSessionConsumed: boolean; blocked?: string }> {
  const gate = await assertEvolutionAllowsStandalonePurchase({
    userId: params.userId,
    patientId: params.patientId,
    evolutionId: params.evolutionId,
  });
  if (!gate.ok) {
    return { purchaseId: "", firstSessionConsumed: false, blocked: gate.error };
  }

  const purchaseType =
    params.type === "SINGLE"
      ? PatientServicePurchaseType.SINGLE
      : PatientServicePurchaseType.PACKAGE;
  const sessions = purchaseType === PatientServicePurchaseType.SINGLE ? 1 : params.sessionCount;
  const allocation = splitCentsAcrossParts(params.agreedPriceCents, sessions);
  const idempotencyKey = `evolution-sale:${params.evolutionId}`;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.patientServicePurchase.findFirst({
      where: { professionalUserId: params.userId, idempotencyKey },
      select: { id: true },
    });
    if (existing) {
      return { purchaseId: existing.id, firstSessionConsumed: false };
    }

    const purchase = await tx.patientServicePurchase.create({
      data: {
        professionalUserId: params.userId,
        patientId: params.patientId,
        professionalServiceId: params.serviceId,
        idempotencyKey,
        type: purchaseType,
        sessionCountTotal: sessions,
        agreedPriceCents: params.agreedPriceCents,
        notes: params.notes,
      },
      select: { id: true },
    });

    for (let seq = 0; seq < sessions; seq++) {
      await tx.patientServiceSession.create({
        data: {
          purchaseId: purchase.id,
          sequence: seq + 1,
          status: PatientServiceSessionStatus.PENDING,
          allocatedPriceCents: allocation[seq] ?? 0,
        },
      });
    }

    let firstSessionConsumed = false;
    if (params.consumeFirstSessionAt) {
      const calendarDayLocal = DateTime.fromJSDate(params.consumeFirstSessionAt, {
        zone: "utc",
      })
        .setZone(DEFAULT_SCHEDULE_TIMEZONE)
        .toFormat("yyyy-LL-dd");

      await tx.$executeRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`${params.userId}:${params.patientId}:${calendarDayLocal}`}))`,
      );

      const alreadyEv = await tx.sessionConsumptionEvent.findUnique({
        where: { evolutionId: params.evolutionId },
        select: { id: true },
      });
      const sameDay = await tx.sessionConsumptionEvent.findFirst({
        where: {
          professionalUserId: params.userId,
          patientId: params.patientId,
          calendarDayLocal,
          source: {
            in: [
              SessionConsumptionSource.APPOINTMENT_COMPLETED,
              SessionConsumptionSource.EVOLUTION_RECORDED,
            ],
          },
        },
        select: { id: true },
      });

      if (!alreadyEv && !sameDay) {
        const first = await tx.patientServiceSession.findFirst({
          where: {
            purchaseId: purchase.id,
            status: PatientServiceSessionStatus.PENDING,
          },
          orderBy: { sequence: "asc" },
          select: { id: true },
        });
        if (first) {
          const claimed = await tx.patientServiceSession.updateMany({
            where: { id: first.id, status: PatientServiceSessionStatus.PENDING },
            data: {
              status: PatientServiceSessionStatus.CONSUMED,
              consumedAt: params.consumeFirstSessionAt,
            },
          });
          if (claimed.count === 1) {
            await tx.sessionConsumptionEvent.create({
              data: {
                professionalUserId: params.userId,
                patientId: params.patientId,
                sessionId: first.id,
                source: SessionConsumptionSource.EVOLUTION_RECORDED,
                consumedAtAnchor: params.consumeFirstSessionAt,
                calendarDayLocal,
                evolutionId: params.evolutionId,
              },
            });
            await reorderPurchaseSessionsChronologically(tx, purchase.id);
            firstSessionConsumed = true;
          }
        }
      }
    }

    return { purchaseId: purchase.id, firstSessionConsumed };
  });
}

async function createEvolution(params: {
  patientId: string;
  content: string;
  date: Date;
  appointmentId?: string;
}): Promise<string> {
  const evo = await prisma.evolution.create({
    data: {
      patientId: params.patientId,
      content: params.content,
      date: params.date,
      appointmentId: params.appointmentId ?? null,
      tags: ["QA", "Canvas"],
    },
    select: { id: true },
  });
  return evo.id;
}

async function countSessions(purchaseId: string) {
  const sessions = await prisma.patientServiceSession.findMany({
    where: { purchaseId },
    orderBy: { sequence: "asc" },
    select: { sequence: true, status: true, consumedAt: true },
  });
  return {
    total: sessions.length,
    consumed: sessions.filter((s) => s.status === PatientServiceSessionStatus.CONSUMED)
      .length,
    pending: sessions.filter((s) => s.status === PatientServiceSessionStatus.PENDING)
      .length,
    sessions,
  };
}

async function main() {
  console.log(`QA Canvas Agenda↔Evolução — ${ADMIN_EMAIL}\n${TAG}\n`);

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

  const user = await prisma.user.findUnique({
    where: { email: ADMIN_EMAIL },
    select: { id: true, name: true, plan: true, email: true },
  });
  if (!user) {
    console.error(`Usuário ${ADMIN_EMAIL} não encontrado.`);
    process.exit(1);
  }
  console.log(`Admin: ${user.name ?? "—"} · plano=${user.plan} · id=${user.id}\n`);

  const services = await prisma.professionalService.findMany({
    where: { userId: user.id, active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, defaultPriceCents: true },
  });
  const plan4 =
    services.find((s) => /plano de 4/i.test(s.name)) ??
    services.find((s) => /\b4\b/.test(s.name) && /plano|atendimento|sess/i.test(s.name));
  const avulsa =
    services.find((s) => /avuls/i.test(s.name)) ??
    services.find((s) => /consulta/i.test(s.name) && !/plano/i.test(s.name)) ??
    services[0];

  check("catálogo tem serviço de plano (~4)", Boolean(plan4), plan4?.name);
  check("catálogo tem serviço avulso/consulta", Boolean(avulsa), avulsa?.name);
  if (!plan4 || !avulsa) {
    console.error("Catálogo insuficiente — abortando.");
    process.exit(1);
  }

  // ── Pacientes ──────────────────────────────────────────────────────────
  const rogerio = await prisma.patient.findFirst({
    where: {
      userId: user.id,
      name: { contains: "Rogério Vieira", mode: "insensitive" },
    },
    select: { id: true, name: true },
  });
  const rogerioAlt = rogerio
    ? null
    : await prisma.patient.findFirst({
        where: {
          userId: user.id,
          OR: [
            { name: { contains: "Rogerio Vieira", mode: "insensitive" } },
            { name: { contains: "Rogério", mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true },
      });
  const rogerioPatient = rogerio ?? rogerioAlt;
  check("paciente antigo Rogério Vieira encontrado", Boolean(rogerioPatient), rogerioPatient?.name);

  if (!rogerioPatient) {
    console.error("Rogério Vieira não encontrado na conta admin — abortando cenários D/B.");
  }

  const almir = await prisma.patient.create({
    data: {
      userId: user.id,
      name: `Almir Cavasco ${TAG}`,
      age: "41",
      diagnosis: "Lombalgia mecânica (M54.5) — caso QA genérico",
      history: `${TAG} Caso genérico: dor lombar há 3 semanas, EVA 4/10, sem irradiação.`,
      agendaOnly: false,
      isShared: false,
    },
    select: { id: true, name: true },
  });
  const cristine = await prisma.patient.create({
    data: {
      userId: user.id,
      name: `Cristine Almeida ${TAG}`,
      age: "29",
      diagnosis: "Cervicalgia (M54.2) — caso QA genérico",
      history: `${TAG} Caso genérico: tensão cervical pós-trabalho remoto, EVA 3/10.`,
      agendaOnly: false,
      isShared: false,
    },
    select: { id: true, name: true },
  });
  console.log(`\nPacientes QA criados:\n  · ${almir.name}\n  · ${cristine.name}\n`);

  const todayIso = new Date().toISOString().slice(0, 10);
  const attendanceAt = noonOn(todayIso);
  // Dias isolados por execução (evita colisão no lock 1 auto/paciente/dia entre runs).
  const dayB = DateTime.fromMillis(STAMP, { zone: DEFAULT_SCHEDULE_TIMEZONE })
    .minus({ days: 45 })
    .toFormat("yyyy-LL-dd");
  const dayD = DateTime.fromMillis(STAMP, { zone: DEFAULT_SCHEDULE_TIMEZONE })
    .minus({ days: 90 })
    .toFormat("yyyy-LL-dd");
  const dayEIso = DateTime.fromMillis(STAMP, { zone: DEFAULT_SCHEDULE_TIMEZONE })
    .plus({ days: 7 })
    .toFormat("yyyy-LL-dd");
  const attendanceB = noonOn(dayB);
  const attendanceD = noonOn(dayD);

  // ═══════════════════════════════════════════════════════════════════════
  // A) Paciente novo + plano de 4
  // ═══════════════════════════════════════════════════════════════════════
  console.log("── A) Paciente novo (Almir) + plano de 4 sessões");
  const evoA = await createEvolution({
    patientId: almir.id,
    date: attendanceAt,
    content: `${TAG} A: Contratou plano de 4 atendimentos; 1ª sessão realizada hoje. Sem valores na narrativa.`,
  });
  // P0: defer — NÃO chamar onEvolutionRecorded antes da compra
  const saleA = await createPurchaseLikeEvolution({
    userId: user.id,
    patientId: almir.id,
    serviceId: plan4.id,
    type: "PACKAGE",
    sessionCount: 4,
    agreedPriceCents: plan4.defaultPriceCents > 0 ? plan4.defaultPriceCents : 60000,
    evolutionId: evoA,
    consumeFirstSessionAt: attendanceAt,
    notes: `${TAG} Plano via Nova Evolução (cenário A)`,
  });
  check("A: compra criada", Boolean(saleA.purchaseId) && !saleA.blocked, saleA.blocked);
  const sessA = await countSessions(saleA.purchaseId);
  check("A: 1 consumed + 3 pending", sessA.consumed === 1 && sessA.pending === 3, JSON.stringify(sessA));
  check("A: firstSessionConsumed=true", saleA.firstSessionConsumed === true);
  const incomeA = await prisma.financialTransaction.count({
    where: {
      purchaseId: saleA.purchaseId,
      kind: FinancialTransactionKind.INCOME,
    },
  });
  check("A: sem receita automática na evolução", incomeA === 0);

  // ═══════════════════════════════════════════════════════════════════════
  // B) Paciente antigo com pacote + novo plano (P0 — sem duplo consumo)
  // ═══════════════════════════════════════════════════════════════════════
  console.log("\n── B) Paciente antigo (Rogério) com pacote prévio + novo plano na evolução");
  if (rogerioPatient) {
    // Sempre cria pacote prévio fresco (não reutiliza runs anteriores).
    const allocation = splitCentsAcrossParts(108000, 8);
    const oldPurchase = await prisma.patientServicePurchase.create({
      data: {
        professionalUserId: user.id,
        patientId: rogerioPatient.id,
        professionalServiceId: plan4.id,
        type: PatientServicePurchaseType.PACKAGE,
        sessionCountTotal: 8,
        agreedPriceCents: 108000,
        notes: `${TAG} Pacote prévio QA para cenário B`,
        idempotencyKey: `qa-old-pkg:${rogerioPatient.id}:${STAMP}`,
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
    check("B: pacote prévio criado para Rogério", true, oldPurchase.id);

    const oldBefore = await countSessions(oldPurchase.id);
    const evoB = await createEvolution({
      patientId: rogerioPatient.id,
      date: attendanceB,
      content: `${TAG} B: Contratou novo plano de 4 atendimentos nesta consulta.`,
    });

    const saleB = await createPurchaseLikeEvolution({
      userId: user.id,
      patientId: rogerioPatient.id,
      serviceId: plan4.id,
      type: "PACKAGE",
      sessionCount: 4,
      agreedPriceCents: plan4.defaultPriceCents > 0 ? plan4.defaultPriceCents : 60000,
      evolutionId: evoB,
      consumeFirstSessionAt: attendanceB,
      notes: `${TAG} Novo plano via evolução (cenário B / P0)`,
    });
    check("B: novo plano criado", Boolean(saleB.purchaseId) && !saleB.blocked);
    check("B: 1ª sessão do plano NOVO consumida", saleB.firstSessionConsumed === true);

    const oldAfter = await countSessions(oldPurchase.id);
    const newSess = await countSessions(saleB.purchaseId);
    check(
      "B: pacote ANTIGO sem consumo extra neste atendimento",
      oldAfter.consumed === oldBefore.consumed,
      `antes=${oldBefore.consumed} depois=${oldAfter.consumed}`,
    );
    check(
      "B: plano NOVO = 1 consumed + 3 pending",
      newSess.consumed === 1 && newSess.pending === 3,
      JSON.stringify(newSess),
    );

    const secondTry = await onEvolutionRecorded({
      professionalUserId: user.id,
      patientId: rogerioPatient.id,
      evolutionDate: attendanceB,
      evolutionId: evoB,
    });
    check(
      "B: 2ª tentativa onEvolutionRecorded não debita de novo",
      secondTry.consumed === false,
      "consumed" in secondTry ? secondTry.reason : "",
    );
  }

  // ═══════════════════════════════════════════════════════════════════════
  // C) Paciente novo + consulta avulsa
  // ═══════════════════════════════════════════════════════════════════════
  console.log("\n── C) Paciente novo (Cristine) + consulta avulsa");
  const evoC = await createEvolution({
    patientId: cristine.id,
    date: attendanceAt,
    content: `${TAG} C: Consulta avulsa de avaliação cervical.`,
  });
  const saleC = await createPurchaseLikeEvolution({
    userId: user.id,
    patientId: cristine.id,
    serviceId: avulsa.id,
    type: "SINGLE",
    sessionCount: 1,
    agreedPriceCents: avulsa.defaultPriceCents > 0 ? avulsa.defaultPriceCents : 22000,
    evolutionId: evoC,
    consumeFirstSessionAt: attendanceAt,
    notes: `${TAG} Avulsa via evolução (cenário C)`,
  });
  check("C: venda avulsa criada", Boolean(saleC.purchaseId) && !saleC.blocked);
  const sessC = await countSessions(saleC.purchaseId);
  check(
    "C: 1 sessão CONSUMED (avulsa)",
    sessC.total === 1 && sessC.consumed === 1,
    JSON.stringify(sessC),
  );

  // ═══════════════════════════════════════════════════════════════════════
  // D) Paciente antigo + consulta avulsa
  // ═══════════════════════════════════════════════════════════════════════
  console.log("\n── D) Paciente antigo (Rogério) + consulta avulsa");
  if (rogerioPatient) {
    const evoD = await createEvolution({
      patientId: rogerioPatient.id,
      date: attendanceD,
      content: `${TAG} D: Consulta avulsa pontual.`,
    });
    const saleD = await createPurchaseLikeEvolution({
      userId: user.id,
      patientId: rogerioPatient.id,
      serviceId: avulsa.id,
      type: "SINGLE",
      sessionCount: 1,
      agreedPriceCents: avulsa.defaultPriceCents > 0 ? avulsa.defaultPriceCents : 22000,
      evolutionId: evoD,
      consumeFirstSessionAt: attendanceD,
      notes: `${TAG} Avulsa Rogério (cenário D)`,
    });
    check("D: avulsa criada", Boolean(saleD.purchaseId) && !saleD.blocked);
    const sessD = await countSessions(saleD.purchaseId);
    check("D: 1 sessão consumida", sessD.consumed === 1 && sessD.total === 1, JSON.stringify(sessD));
  }

  // ═══════════════════════════════════════════════════════════════════════
  // E) Evoluir do slot da Agenda + P2
  // ═══════════════════════════════════════════════════════════════════════
  console.log("\n── E) Evoluir do slot da Agenda (Almir) + guarda P2");
  // Dia civil distinto do cenário A (same-day lock: 1 auto/paciente/dia).
  const startAt = new Date(`${dayEIso}T18:00:00.000Z`);
  const endAt = new Date(`${dayEIso}T19:00:00.000Z`);
  // Reusa plano A: liga 2ª sessão pendente a uma marcação
  const pending2 = await prisma.patientServiceSession.findFirst({
    where: {
      purchaseId: saleA.purchaseId,
      status: PatientServiceSessionStatus.PENDING,
    },
    orderBy: { sequence: "asc" },
    select: { id: true, sequence: true },
  });
  check("E: há sessão pendente no plano do Almir", Boolean(pending2), pending2 ? `#${pending2.sequence}` : "");

  const appt = await prisma.appointment.create({
    data: {
      professionalUserId: user.id,
      patientId: almir.id,
      startAt,
      endAt,
      timezoneAtBooking: DEFAULT_SCHEDULE_TIMEZONE,
      status: AppointmentStatus.SCHEDULED,
      visitKind: AppointmentVisitKind.UNIQUE_CONSULTATION,
      title: `${TAG} Sessão de pacote`,
      professionalServiceId: plan4.id,
    },
    select: { id: true },
  });

  const link = await linkFirstPendingSessionFromPurchaseToAppointment({
    professionalUserId: user.id,
    appointmentId: appt.id,
    purchaseId: saleA.purchaseId,
    professionalServiceId: plan4.id,
  });
  check(
    "E: sessão ligada à marcação (TREATMENT_PLAN)",
    link.linked === true,
    link.linked ? `seq=${link.sequence}` : link.reason,
  );

  // Completa via efeitos da agenda (como saveEvolution P1 faria primeiro)
  const apptRow = await prisma.appointment.findUniqueOrThrow({
    where: { id: appt.id },
    select: {
      id: true,
      patientId: true,
      startAt: true,
      timezoneAtBooking: true,
      patientServiceSessionId: true,
      status: true,
    },
  });
  await prisma.appointment.update({
    where: { id: appt.id },
    data: { status: AppointmentStatus.COMPLETED },
  });

  const effects = await runAppointmentCompletionFinanceEffects({
    id: apptRow.id,
    patientId: almir.id,
    professionalUserId: user.id,
    startAt: apptRow.startAt,
    timezoneAtBooking: apptRow.timezoneAtBooking,
    patientServiceSessionId: apptRow.patientServiceSessionId,
  });
  check("E: consumo via COMPLETED da agenda", effects.sessionConsumed === true);

  const evoE = await createEvolution({
    patientId: almir.id,
    date: apptRow.startAt,
    appointmentId: appt.id,
    content: `${TAG} E: Evolução a partir do slot da agenda.`,
  });

  // P1: onEvolutionRecorded depois — não deve duplicar
  const afterEvo = await onEvolutionRecorded({
    professionalUserId: user.id,
    patientId: almir.id,
    evolutionDate: apptRow.startAt,
    evolutionId: evoE,
    appointmentId: appt.id,
  });
  check(
    "E: onEvolutionRecorded pós-COMPLETED não duplica",
    afterEvo.consumed === false,
    "consumed" in afterEvo ? afterEvo.reason : "",
  );

  const sessE = await countSessions(saleA.purchaseId);
  check(
    "E: plano Almir agora 2 consumed (A+E)",
    sessE.consumed === 2 && sessE.pending === 2,
    JSON.stringify(sessE),
  );

  // P2: tentar venda com evolutionId da evolução-da-agenda
  const p2 = await createPurchaseLikeEvolution({
    userId: user.id,
    patientId: almir.id,
    serviceId: plan4.id,
    type: "PACKAGE",
    sessionCount: 4,
    agreedPriceCents: 60000,
    evolutionId: evoE,
    consumeFirstSessionAt: attendanceAt,
    notes: `${TAG} tentativa ilegal P2`,
  });
  check(
    "P2: venda bloqueada para evolução com appointmentId",
    Boolean(p2.blocked) && !p2.purchaseId,
    p2.blocked?.slice(0, 80),
  );

  // Retry idempotente da compra A
  const retryA = await createPurchaseLikeEvolution({
    userId: user.id,
    patientId: almir.id,
    serviceId: plan4.id,
    type: "PACKAGE",
    sessionCount: 4,
    agreedPriceCents: plan4.defaultPriceCents > 0 ? plan4.defaultPriceCents : 60000,
    evolutionId: evoA,
    notes: `${TAG} retry`,
  });
  check(
    "Idempotência: retry evolution-sale não cria 2ª compra",
    retryA.purchaseId === saleA.purchaseId,
    retryA.purchaseId,
  );

  console.log(`\n═══ Resultado: ${passed} ok · ${failed} falhas ═══`);
  console.log(
    `Pacientes QA (permanecem na conta para inspeção): ${almir.name} · ${cristine.name}`,
  );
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
