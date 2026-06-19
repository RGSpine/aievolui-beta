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
}): Promise<ReconcileConsumptionResult> {
  const {
    professionalUserId,
    patientId,
    anchorUtc,
    calendarTimezone,
    source,
    appointmentId,
    evolutionId,
  } = params;

  const tz = calendarTimezone.trim() || DEFAULT_SCHEDULE_TIMEZONE;
  const calendarDayLocal = anchorCalendarDayLocal(anchorUtc, tz);

  try {
    return await prisma.$transaction(async (tx) => {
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

      const session = await tx.patientServiceSession.findFirst({
        where: {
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

      await tx.patientServiceSession.update({
        where: { id: session.id },
        data: {
          status: PatientServiceSessionStatus.CONSUMED,
          consumedAt: nowAnchor,
        },
      });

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

      return { consumed: true, sessionId: session.id };
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro desconhecido";
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { consumed: false, reason: "Consumo já registrado." };
    }
    throw e;
  }
}

/** Marca sessão realizada manualmente pelo profissional (sem vínculo de agenda/evolução). */
export async function consumeSessionManually(sessionId: string, professionalUserId: string): Promise<
  | { ok: true }
  | { ok: false; error: string }
> {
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
    if (session.status !== PatientServiceSessionStatus.PENDING) {
      return { ok: false, error: "Sessão não está pendente." };
    }

    const tz = DEFAULT_SCHEDULE_TIMEZONE;
    const anchorUtc = new Date();

    await tx.patientServiceSession.update({
      where: { id: session.id },
      data: {
        status: PatientServiceSessionStatus.CONSUMED,
        consumedAt: anchorUtc,
      },
    });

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
  return tryConsumePendingSessionForPatient({
    professionalUserId: params.professionalUserId,
    patientId: params.patientId,
    anchorUtc: params.evolutionDate,
    calendarTimezone: DEFAULT_SCHEDULE_TIMEZONE,
    source: SessionConsumptionSource.EVOLUTION_RECORDED,
    evolutionId: params.evolutionId,
    appointmentId: params.appointmentId ?? null,
  });
}

export type AppointmentConsumptionHint = {
  id: string;
  patientId: string;
  professionalUserId: string;
  startAt: Date;
  timezoneAtBooking: string;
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
  });
}
