import { DateTime } from "luxon";
import {
  PatientServiceSessionStatus,
  Prisma,
  SessionConsumptionSource,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DEFAULT_SCHEDULE_TIMEZONE } from "@/lib/schedule-temporal-parse";

function anchorCalendarDayLocal(anchorUtc: Date, timezoneIana: string): string {
  return DateTime.fromJSDate(anchorUtc, { zone: "utc" })
    .setZone(timezoneIana)
    .toFormat("yyyy-LL-dd");
}

/**
 * Reordena `sequence` do pacote: realizadas por `consumedAt` crescente,
 * depois pendentes (e demais) na ordem anterior. Assim «Sessão 1…N»
 * reflete a cronologia dos atendimentos, mesmo se datas forem lançadas fora de ordem.
 */
export async function reorderPurchaseSessionsChronologically(
  tx: Prisma.TransactionClient,
  purchaseId: string,
): Promise<void> {
  const sessions = await tx.patientServiceSession.findMany({
    where: { purchaseId },
    select: { id: true, status: true, sequence: true, consumedAt: true },
  });
  if (sessions.length <= 1) return;

  const consumed = sessions
    .filter((s) => s.status === PatientServiceSessionStatus.CONSUMED)
    .sort((a, b) => {
      const ta = a.consumedAt?.getTime() ?? 0;
      const tb = b.consumedAt?.getTime() ?? 0;
      if (ta !== tb) return ta - tb;
      return a.sequence - b.sequence;
    });
  const pending = sessions
    .filter((s) => s.status === PatientServiceSessionStatus.PENDING)
    .sort((a, b) => a.sequence - b.sequence);
  const other = sessions
    .filter(
      (s) =>
        s.status !== PatientServiceSessionStatus.CONSUMED &&
        s.status !== PatientServiceSessionStatus.PENDING,
    )
    .sort((a, b) => a.sequence - b.sequence);

  const ordered = [...consumed, ...pending, ...other];
  const alreadyOk = ordered.every((s, i) => s.sequence === i + 1);
  if (alreadyOk) return;

  // Duas fases por causa de @@unique([purchaseId, sequence]).
  const tempBase = 100_000;
  for (let i = 0; i < ordered.length; i++) {
    await tx.patientServiceSession.update({
      where: { id: ordered[i]!.id },
      data: { sequence: tempBase + i },
    });
  }
  for (let i = 0; i < ordered.length; i++) {
    await tx.patientServiceSession.update({
      where: { id: ordered[i]!.id },
      data: { sequence: i + 1 },
    });
  }
}

export type ReconcileConsumptionResult =
  | { consumed: true; sessionId: string }
  | { consumed: false; reason: string };

/**
 * Debita uma sessão pendente (FIFO) quando a agenda é concluída ou há evolução.
 * Idempotente por appointment/evolution e respeita no máximo um consumo automático por paciente por dia civil (fuso informado).
 */
export async function tryConsumePendingSessionForPatient(params: {
  professionalUserId: string;
  patientId: string;
  anchorUtc: Date;
  calendarTimezone: string;
  source:
    | typeof SessionConsumptionSource.APPOINTMENT_COMPLETED
    | typeof SessionConsumptionSource.EVOLUTION_RECORDED;
  appointmentId?: string | null;
  evolutionId?: string | null;
  preferredSessionId?: string | null;
}): Promise<ReconcileConsumptionResult> {
  const {
    professionalUserId,
    patientId,
    anchorUtc,
    calendarTimezone,
    source,
    appointmentId,
    evolutionId,
    preferredSessionId,
  } = params;

  const tz = calendarTimezone.trim() || DEFAULT_SCHEDULE_TIMEZONE;
  const calendarDayLocal = anchorCalendarDayLocal(anchorUtc, tz);

  try {
    return await prisma.$transaction(async (tx) => {
      // Serializa consumos automáticos do mesmo paciente/dia. Assim duas vias
      // simultâneas (Agenda + Evolução) não debitam sessões diferentes.
      // $executeRaw: pg_advisory_xact_lock retorna void — $queryRaw falha ao deserializar.
      await tx.$executeRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`${professionalUserId}:${patientId}:${calendarDayLocal}`}))`,
      );

      if (appointmentId) {
        const byAppt = await tx.sessionConsumptionEvent.findUnique({
          where: { appointmentId },
          select: { id: true },
        });
        if (byAppt) {
          return { consumed: false, reason: "Marcação já vinculou consumo." };
        }
      }
      if (evolutionId) {
        const byEv = await tx.sessionConsumptionEvent.findUnique({
          where: { evolutionId },
          select: { id: true },
        });
        if (byEv) {
          return { consumed: false, reason: "Evolução já vinculou consumo." };
        }
      }

      const sameDayAuto = await tx.sessionConsumptionEvent.findFirst({
        where: {
          professionalUserId,
          patientId,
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
      if (sameDayAuto) {
        return {
          consumed: false,
          reason: "Já houve consumo automático neste paciente neste dia civil.",
        };
      }

      let resolvedSessionId = preferredSessionId ?? null;
      if (!resolvedSessionId && appointmentId) {
        const appointment = await tx.appointment.findFirst({
          where: { id: appointmentId, professionalUserId, patientId },
          select: {
            patientServiceSessionId: true,
            originatedPurchase: {
              select: {
                sessions: {
                  where: { status: PatientServiceSessionStatus.PENDING },
                  orderBy: { sequence: "asc" },
                  select: { id: true },
                  take: 1,
                },
              },
            },
          },
        });
        resolvedSessionId =
          appointment?.patientServiceSessionId ??
          appointment?.originatedPurchase?.sessions[0]?.id ??
          null;
      }

      const session = await tx.patientServiceSession.findFirst({
        where: {
          ...(resolvedSessionId ? { id: resolvedSessionId } : {}),
          status: PatientServiceSessionStatus.PENDING,
          purchase: { patientId, professionalUserId },
        },
        orderBy: [{ purchase: { purchasedAt: "asc" } }, { sequence: "asc" }],
        select: {
          id: true,
          purchaseId: true,
          purchase: { select: { professionalUserId: true, patientId: true } },
        },
      });

      if (!session) {
        return {
          consumed: false,
          reason: "Sem sessão pendente em pacotes/compras ativas para este paciente.",
        };
      }

      const nowAnchor = anchorUtc;

      const claimed = await tx.patientServiceSession.updateMany({
        where: {
          id: session.id,
          status: PatientServiceSessionStatus.PENDING,
        },
        data: {
          status: PatientServiceSessionStatus.CONSUMED,
          consumedAt: nowAnchor,
        },
      });
      if (claimed.count !== 1) {
        return { consumed: false, reason: "Sessão já foi consumida por outra operação." };
      }

      await tx.sessionConsumptionEvent.create({
        data: {
          professionalUserId: session.purchase.professionalUserId,
          patientId: session.purchase.patientId,
          sessionId: session.id,
          source,
          consumedAtAnchor: nowAnchor,
          calendarDayLocal,
          appointmentId: appointmentId ?? null,
          evolutionId: evolutionId ?? null,
        },
      });

      await reorderPurchaseSessionsChronologically(tx, session.purchaseId);

      return { consumed: true, sessionId: session.id };
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { consumed: false, reason: "Consumo já registrado." };
    }
    throw e;
  }
}

/** Marca sessão realizada manualmente pelo profissional (sem vínculo de agenda/evolução). */
export async function consumeSessionManually(
  sessionId: string,
  professionalUserId: string,
  options?: {
    /**
     * Validação de acesso ao paciente da compra — executada DENTRO da mesma
     * transação que consome a sessão (evita TOCTOU entre check e mutate).
     */
    assertPatientAccess?: (
      patientId: string | null,
    ) => Promise<{ ok: true } | { ok: false; error: string }>;
    /** Data efetiva informada pelo profissional para uma baixa manual histórica. */
    consumedAt?: Date;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  return prisma.$transaction(async (tx) => {
    const session = await tx.patientServiceSession.findFirst({
      where: {
        id: sessionId,
        purchase: { professionalUserId },
      },
      include: {
        purchase: true,
      },
    });
    if (!session) {
      return { ok: false, error: "Sessão não encontrada." };
    }
    if (!session.purchase) {
      return { ok: false, error: "Sessão sem compra associada." };
    }
    if (session.status !== PatientServiceSessionStatus.PENDING) {
      return { ok: false, error: "Sessão não está pendente." };
    }

    if (options?.assertPatientAccess) {
      const access = await options.assertPatientAccess(session.purchase.patientId);
      if (!access.ok) {
        return { ok: false, error: access.error };
      }
    }

    const tz = DEFAULT_SCHEDULE_TIMEZONE;
    const anchorUtc = options?.consumedAt ?? new Date();

    const claimed = await tx.patientServiceSession.updateMany({
      where: {
        id: session.id,
        status: PatientServiceSessionStatus.PENDING,
      },
      data: {
        status: PatientServiceSessionStatus.CONSUMED,
        consumedAt: anchorUtc,
      },
    });
    if (claimed.count !== 1) {
      return { ok: false, error: "Sessão já foi consumida por outra operação." };
    }

    await tx.sessionConsumptionEvent.create({
      data: {
        professionalUserId: session.purchase.professionalUserId,
        patientId: session.purchase.patientId,
        sessionId: session.id,
        source: SessionConsumptionSource.MANUAL,
        consumedAtAnchor: anchorUtc,
        calendarDayLocal: anchorCalendarDayLocal(anchorUtc, tz),
        appointmentId: null,
        evolutionId: null,
      },
    });

    await reorderPurchaseSessionsChronologically(tx, session.purchaseId);

    return { ok: true };
  });
}

/** Após criar evolução: tenta debitar pacote usando a data informada ao prontuário. */
export async function onEvolutionRecorded(params: {
  professionalUserId: string;
  patientId: string;
  evolutionDate: Date;
  evolutionId: string;
  appointmentId?: string | null;
}): Promise<ReconcileConsumptionResult> {
  let calendarTimezone = DEFAULT_SCHEDULE_TIMEZONE;
  let preferredSessionId: string | null = null;

  if (params.appointmentId) {
    const appt = await prisma.appointment.findFirst({
      where: {
        id: params.appointmentId,
        professionalUserId: params.professionalUserId,
      },
      select: {
        timezoneAtBooking: true,
        patientServiceSessionId: true,
      },
    });
    if (appt?.timezoneAtBooking?.trim()) {
      calendarTimezone = appt.timezoneAtBooking;
    }
    preferredSessionId = appt?.patientServiceSessionId ?? null;
  }

  return tryConsumePendingSessionForPatient({
    professionalUserId: params.professionalUserId,
    patientId: params.patientId,
    anchorUtc: params.evolutionDate,
    calendarTimezone,
    source: SessionConsumptionSource.EVOLUTION_RECORDED,
    evolutionId: params.evolutionId,
    appointmentId: params.appointmentId ?? null,
    preferredSessionId,
  });
}

export type AppointmentConsumptionHint = {
  id: string;
  patientId: string;
  professionalUserId: string;
  startAt: Date;
  timezoneAtBooking: string;
  patientServiceSessionId?: string | null;
};

/** Chamado quando `Appointment.status` passa para COMPLETED (ver action de agenda). */
export async function onAppointmentMarkedCompleted(
  row: AppointmentConsumptionHint,
): Promise<ReconcileConsumptionResult> {
  return tryConsumePendingSessionForPatient({
    professionalUserId: row.professionalUserId,
    patientId: row.patientId,
    anchorUtc: row.startAt,
    calendarTimezone: row.timezoneAtBooking,
    source: SessionConsumptionSource.APPOINTMENT_COMPLETED,
    appointmentId: row.id,
    preferredSessionId: row.patientServiceSessionId ?? null,
  });
}
