import { z } from "zod";
import {
  AppointmentCareSetting,
  AppointmentConfirmationStatus,
  AppointmentSource,
  AppointmentStatus,
  AppointmentVisitKind,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { appointmentPatientDisplayName, clinicalPatientWhere } from "@/lib/patient-clinical-scope";
import { sanitizeText } from "@/lib/sanitize";
import { resolvePatientAgendaColor } from "@/lib/patient-agenda-color";
import { findAppointmentOverlap } from "@/lib/appointment-availability";
import { runAppointmentCompletionFinanceEffects } from "@/lib/finance/appointment-income";
import type { AppointmentCompletionEffects } from "@/lib/finance/appointment-income";
import { DEFAULT_SCHEDULE_TIMEZONE } from "@/lib/schedule-temporal-parse";
import { scheduleGoogleCalendarPush } from "@/lib/google-calendar-push";
import { resolveTreatmentPlanSessionForAppointment } from "@/lib/appointment-plan-session";
import { resolveConfirmationStatusFromGuess } from "@/lib/appointment-confirmation";
import {
  appointmentCareSettingSchema,
  appointmentConfirmationStatusSchema,
  appointmentMetaFieldsSchema,
  appointmentVisitKindSchema,
} from "@/lib/appointment-fields-schema";
import {
  formatSuggestedSlotsMessage,
  suggestAlternativeSlots,
  type SuggestedSlot,
} from "@/lib/appointment-suggested-slots";

const appointmentSourceSchema = z.enum(["MANUAL", "VOICE", "OCR", "GOOGLE_SYNC"]);
const appointmentStatusSchema = z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]);

export const createAppointmentInputSchema = z
  .object({
    patientId: z.string().min(1).optional(),
    newPatientName: z.string().min(1).max(200).optional(),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    timezoneAtBooking: z.string().min(1).max(64).optional(),
    source: appointmentSourceSchema.optional(),
    title: z.string().max(500).optional(),
    visitKind: appointmentVisitKindSchema.optional(),
    careSetting: appointmentCareSettingSchema.optional(),
    priceCents: appointmentMetaFieldsSchema.shape.priceCents,
    notes: appointmentMetaFieldsSchema.shape.notes,
    patientServiceSessionId: appointmentMetaFieldsSchema.shape.patientServiceSessionId,
    professionalServiceId: appointmentMetaFieldsSchema.shape.professionalServiceId,
    confirmationStatus: appointmentConfirmationStatusSchema.optional(),
  })
  .refine((d) => d.endAt.getTime() > d.startAt.getTime(), {
    message: "endAt deve ser posterior a startAt.",
    path: ["endAt"],
  })
  .refine(
    (d) => {
      const hasId = Boolean(d.patientId?.trim());
      const hasName = Boolean(d.newPatientName?.trim());
      return hasId !== hasName;
    },
    {
      message: "Selecione um paciente existente ou informe o nome de um novo paciente.",
      path: ["patientId"],
    },
  );

export const updateAppointmentInputSchema = z
  .object({
    appointmentId: z.string().min(1),
    patientId: z.string().min(1).optional(),
    newPatientName: z.string().min(2).max(200).optional(),
    startAt: z.coerce.date().optional(),
    endAt: z.coerce.date().optional(),
    status: appointmentStatusSchema.optional(),
    title: z.string().max(500).nullable().optional(),
    timezoneAtBooking: z.string().min(1).max(64).optional(),
    visitKind: appointmentVisitKindSchema.optional(),
    careSetting: appointmentCareSettingSchema.optional(),
    priceCents: appointmentMetaFieldsSchema.shape.priceCents,
    notes: appointmentMetaFieldsSchema.shape.notes,
    patientServiceSessionId: appointmentMetaFieldsSchema.shape.patientServiceSessionId,
    professionalServiceId: appointmentMetaFieldsSchema.shape.professionalServiceId,
    confirmationStatus: appointmentConfirmationStatusSchema.optional(),
  })
  .refine(
    (d) => {
      if (d.startAt && d.endAt) {
        return d.endAt.getTime() > d.startAt.getTime();
      }
      return true;
    },
    { message: "endAt deve ser posterior a startAt.", path: ["endAt"] },
  );

export const cancelAppointmentInputSchema = z.object({
  appointmentId: z.string().min(1),
});

export const listAppointmentsRangeSchema = z
  .object({
    start: z.coerce.date(),
    end: z.coerce.date(),
  })
  .refine((d) => d.end.getTime() > d.start.getTime(), {
    message: "Intervalo inválido.",
    path: ["end"],
  });

export type AppointmentServiceResult<T = unknown> =
  | { success: true; data?: T; createdPatient?: boolean }
  | { success: false; error: string; suggestedSlots?: SuggestedSlot[] };

export type AppointmentListItem = {
  id: string;
  patientId: string;
  patientName: string;
  /** Cor efetiva na barra lateral do card (hex). */
  patientAgendaColor: string;
  startAt: Date;
  endAt: Date;
  status: AppointmentStatus;
  title: string | null;
  timezoneAtBooking: string;
  source: AppointmentSource;
  visitKind: AppointmentVisitKind;
  careSetting: AppointmentCareSetting;
  priceCents: number | null;
  notes: string | null;
  patientServiceSessionId: string | null;
  professionalServiceId: string | null;
  serviceName: string | null;
  hasFinanceIncome: boolean;
  confirmationStatus: AppointmentConfirmationStatus;
  evolutionId: string | null;
  hasEvolution: boolean;
};

type ResolvedAppointmentMeta = {
  visitKind: AppointmentVisitKind;
  careSetting: AppointmentCareSetting;
  priceCents: number | null;
  notes: string | null;
  patientServiceSessionId: string | null;
  professionalServiceId: string | null;
};

async function assertProfessionalServiceOwnedByUser(
  professionalServiceId: string,
  professionalUserId: string,
): Promise<{ ok: true; defaultPriceCents: number } | { ok: false; error: string }> {
  const service = await prisma.professionalService.findFirst({
    where: { id: professionalServiceId, userId: professionalUserId, active: true },
    select: { id: true, defaultPriceCents: true },
  });
  if (!service) {
    return { ok: false, error: "Serviço não encontrado no catálogo ou inativo." };
  }
  return { ok: true, defaultPriceCents: service.defaultPriceCents };
}

async function resolveAppointmentMetaForWrite(params: {
  professionalUserId: string;
  patientId: string;
  visitKind?: AppointmentVisitKind;
  careSetting?: AppointmentCareSetting;
  priceCents?: number | null;
  notes?: string | null;
  patientServiceSessionId?: string | null;
  professionalServiceId?: string | null;
  currentAppointmentId?: string;
  existing?: Partial<ResolvedAppointmentMeta>;
}): Promise<{ ok: true; data: ResolvedAppointmentMeta } | { ok: false; error: string }> {
  const visitKind = params.visitKind ?? params.existing?.visitKind ?? AppointmentVisitKind.UNIQUE_CONSULTATION;
  const careSetting =
    params.careSetting ?? params.existing?.careSetting ?? AppointmentCareSetting.IN_PERSON_CLINIC;

  const planRes = await resolveTreatmentPlanSessionForAppointment({
    professionalUserId: params.professionalUserId,
    patientId: params.patientId,
    visitKind,
    explicitSessionId:
      visitKind === AppointmentVisitKind.TREATMENT_PLAN
        ? (params.patientServiceSessionId ?? params.existing?.patientServiceSessionId)
        : null,
    currentAppointmentId: params.currentAppointmentId,
  });
  if (!planRes.ok) {
    return { ok: false, error: planRes.error };
  }

  const notesRaw =
    params.notes !== undefined ? params.notes : (params.existing?.notes ?? null);
  const notes = notesRaw === null || notesRaw === undefined ? null : sanitizeText(notesRaw);

  let professionalServiceId: string | null;
  if (visitKind === AppointmentVisitKind.TREATMENT_PLAN && planRes.sessionId) {
    professionalServiceId = planRes.professionalServiceId;
  } else if (params.professionalServiceId !== undefined) {
    const raw = params.professionalServiceId?.trim();
    if (!raw) {
      professionalServiceId = null;
    } else {
      const svc = await assertProfessionalServiceOwnedByUser(raw, params.professionalUserId);
      if (!svc.ok) {
        return { ok: false, error: svc.error };
      }
      professionalServiceId = raw;
    }
  } else {
    professionalServiceId = params.existing?.professionalServiceId ?? null;
  }

  let priceCents: number | null;
  if (params.priceCents !== undefined) {
    priceCents = params.priceCents;
  } else if (visitKind === AppointmentVisitKind.TREATMENT_PLAN && planRes.sessionId) {
    priceCents = planRes.priceCents;
  } else if (professionalServiceId) {
    const svc = await assertProfessionalServiceOwnedByUser(
      professionalServiceId,
      params.professionalUserId,
    );
    if (!svc.ok) {
      return { ok: false, error: svc.error };
    }
    priceCents =
      svc.defaultPriceCents > 0
        ? svc.defaultPriceCents
        : (params.existing?.priceCents ?? null);
  } else {
    priceCents = params.existing?.priceCents ?? null;
  }

  return {
    ok: true,
    data: {
      visitKind,
      careSetting,
      priceCents,
      notes,
      patientServiceSessionId:
        visitKind === AppointmentVisitKind.TREATMENT_PLAN && planRes.sessionId
          ? planRes.sessionId
          : null,
      professionalServiceId,
    },
  };
}

async function assertPatientOwnedByProfessional(
  patientId: string,
  professionalUserId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, userId: professionalUserId },
    select: { id: true },
  });
  if (!patient) {
    return { ok: false, error: "Paciente não encontrado ou sem permissão." };
  }
  return { ok: true };
}

export async function createAppointmentForUser(
  userId: string,
  input: unknown,
): Promise<AppointmentServiceResult<{ id: string }>> {
  const parsed = createAppointmentInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }

  const {
    patientId,
    newPatientName,
    startAt,
    endAt,
    timezoneAtBooking,
    source,
    title,
    visitKind,
    careSetting,
    priceCents,
    notes,
    patientServiceSessionId,
    professionalServiceId,
    confirmationStatus,
  } = parsed.data;
  const tz = timezoneAtBooking ?? DEFAULT_SCHEDULE_TIMEZONE;
  let createdPatient = false;

  let resolvedPatientId: string;

  if (newPatientName?.trim()) {
    const name = sanitizeText(newPatientName.trim());
    if (name.length < 2) {
      return { success: false, error: "Nome do paciente deve ter pelo menos 2 caracteres." };
    }
    // Preferir ficha clínica existente com o mesmo nome.
    const clinical = await prisma.patient.findFirst({
      where: {
        userId,
        agendaOnly: false,
        name: { equals: name, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (clinical) {
      resolvedPatientId = clinical.id;
    } else {
      // Compromisso / nome livre: placeholder agendaOnly — NÃO entra na lista de pacientes.
      const existingAgenda = await prisma.patient.findFirst({
        where: {
          userId,
          agendaOnly: true,
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (existingAgenda) {
        resolvedPatientId = existingAgenda.id;
      } else {
        const created = await prisma.patient.create({
          data: { name, userId, agendaOnly: true },
          select: { id: true },
        });
        resolvedPatientId = created.id;
        createdPatient = true;
      }
    }
  } else {
    resolvedPatientId = patientId!;
    const own = await assertPatientOwnedByProfessional(resolvedPatientId, userId);
    if (!own.ok) {
      return { success: false, error: own.error };
    }
    const clinical = await prisma.patient.findFirst({
      where: { id: resolvedPatientId, userId, ...clinicalPatientWhere },
      select: { id: true },
    });
    if (!clinical) {
      return {
        success: false,
        error: "Selecione um paciente clínico da lista, ou use um nome livre (compromisso).",
      };
    }
  }

  const overlap = await findAppointmentOverlap(userId, startAt, endAt);
  if (overlap.overlapping) {
    const durationMin = Math.round((endAt.getTime() - startAt.getTime()) / 60_000);
    const suggestions = await suggestAlternativeSlots({
      professionalUserId: userId,
      preferredStartUtc: startAt,
      durationMinutes: Math.max(15, durationMin),
      timezone: tz,
    });
    return {
      success: false,
      error:
        "Horário indisponível (conflito com outra marcação)." +
        formatSuggestedSlotsMessage(suggestions),
      suggestedSlots: suggestions,
    };
  }

  const metaRes = await resolveAppointmentMetaForWrite({
    professionalUserId: userId,
    patientId: resolvedPatientId,
    visitKind,
    careSetting,
    priceCents,
    notes,
    patientServiceSessionId,
    professionalServiceId,
  });
  if (!metaRes.ok) {
    return { success: false, error: metaRes.error };
  }

  const row = await prisma.appointment.create({
    data: {
      professionalUserId: userId,
      patientId: resolvedPatientId,
      startAt,
      endAt,
      timezoneAtBooking: tz,
      source: source ?? AppointmentSource.MANUAL,
      title: title ? sanitizeText(title) : null,
      visitKind: metaRes.data.visitKind,
      careSetting: metaRes.data.careSetting,
      priceCents: metaRes.data.priceCents,
      notes: metaRes.data.notes,
      patientServiceSessionId: metaRes.data.patientServiceSessionId,
      professionalServiceId: metaRes.data.professionalServiceId,
      confirmationStatus: resolveConfirmationStatusFromGuess(confirmationStatus),
    },
    select: { id: true },
  });

  scheduleGoogleCalendarPush(userId, row.id);

  return { success: true, data: { id: row.id }, createdPatient };
}

export async function updateAppointmentForUser(
  userId: string,
  input: unknown,
): Promise<
  AppointmentServiceResult<{
    id: string;
    becameCompleted?: boolean;
    patientId?: string;
    completionEffects?: AppointmentCompletionEffects;
  }>
> {
  const parsed = updateAppointmentInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }

  const {
    appointmentId,
    patientId,
    newPatientName,
    startAt,
    endAt,
    status,
    title,
    timezoneAtBooking,
    visitKind,
    careSetting,
    priceCents,
    notes,
    patientServiceSessionId,
    professionalServiceId,
    confirmationStatus,
  } = parsed.data;

  const existing = await prisma.appointment.findFirst({
    where: { id: appointmentId, professionalUserId: userId },
  });
  if (!existing) {
    return { success: false, error: "Marcação não encontrada." };
  }

  if (existing.status === AppointmentStatus.CANCELLED && (startAt || endAt || patientId)) {
    return { success: false, error: "Marcação cancelada não pode ser alterada." };
  }

  const nextPatientId = patientId ?? existing.patientId;
  if (patientId) {
    const own = await assertPatientOwnedByProfessional(patientId, userId);
    if (!own.ok) {
      return { success: false, error: own.error };
    }
  }

  if (newPatientName?.trim()) {
    const name = sanitizeText(newPatientName.trim());
    if (name.length < 2) {
      return { success: false, error: "Nome do paciente deve ter pelo menos 2 caracteres." };
    }
    const own = await assertPatientOwnedByProfessional(nextPatientId, userId);
    if (!own.ok) {
      return { success: false, error: own.error };
    }
    const current = await prisma.patient.findFirst({
      where: { id: nextPatientId, userId },
      select: { id: true, agendaOnly: true },
    });
    if (!current) {
      return { success: false, error: "Paciente não encontrado ou sem permissão." };
    }
    // Renomear placeholder da agenda; ficha clínica não é criada/promovida pela marcação.
    await prisma.patient.update({
      where: { id: nextPatientId },
      data: {
        name,
        ...(current.agendaOnly ? { agendaOnly: true } : {}),
      },
    });
  }

  const nextStart = startAt ?? existing.startAt;
  const nextEnd = endAt ?? existing.endAt;
  const effectiveStatus = status ?? existing.status;
  const becameCompleted =
    existing.status !== AppointmentStatus.COMPLETED &&
    effectiveStatus === AppointmentStatus.COMPLETED;

  if (nextEnd.getTime() <= nextStart.getTime()) {
    return { success: false, error: "endAt deve ser posterior a startAt." };
  }

  const willBeActive = effectiveStatus !== AppointmentStatus.CANCELLED;

  if (willBeActive) {
    const overlap = await findAppointmentOverlap(userId, nextStart, nextEnd, {
      excludeAppointmentId: appointmentId,
    });
    if (overlap.overlapping) {
      const durationMin = Math.round((nextEnd.getTime() - nextStart.getTime()) / 60_000);
      const tz = timezoneAtBooking ?? existing.timezoneAtBooking;
      const suggestions = await suggestAlternativeSlots({
        professionalUserId: userId,
        preferredStartUtc: nextStart,
        durationMinutes: Math.max(15, durationMin),
        timezone: tz,
      });
      return {
        success: false,
        error:
          "Horário indisponível (conflito com outra marcação)." +
          formatSuggestedSlotsMessage(suggestions),
        suggestedSlots: suggestions,
      };
    }
  }

  const metaTouched =
    visitKind !== undefined ||
    careSetting !== undefined ||
    priceCents !== undefined ||
    notes !== undefined ||
    patientServiceSessionId !== undefined ||
    professionalServiceId !== undefined ||
    patientId !== undefined;

  let resolvedMeta: ResolvedAppointmentMeta | null = null;
  if (metaTouched) {
    const metaRes = await resolveAppointmentMetaForWrite({
      professionalUserId: userId,
      patientId: nextPatientId,
      visitKind,
      careSetting,
      priceCents,
      notes,
      patientServiceSessionId,
      professionalServiceId,
      currentAppointmentId: appointmentId,
      existing: {
        visitKind: existing.visitKind,
        careSetting: existing.careSetting,
        priceCents: existing.priceCents,
        notes: existing.notes,
        patientServiceSessionId: existing.patientServiceSessionId,
        professionalServiceId: existing.professionalServiceId,
      },
    });
    if (!metaRes.ok) {
      return { success: false, error: metaRes.error };
    }
    resolvedMeta = metaRes.data;
  }

  await prisma.appointment.update({
    where: { id: appointmentId },
    data: {
      ...(patientId !== undefined ? { patientId: nextPatientId } : {}),
      ...(startAt !== undefined ? { startAt: nextStart } : {}),
      ...(endAt !== undefined ? { endAt: nextEnd } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(title !== undefined
        ? { title: title === null ? null : sanitizeText(title) }
        : {}),
      ...(timezoneAtBooking !== undefined ? { timezoneAtBooking } : {}),
      ...(resolvedMeta
        ? {
            visitKind: resolvedMeta.visitKind,
            careSetting: resolvedMeta.careSetting,
            priceCents: resolvedMeta.priceCents,
            notes: resolvedMeta.notes,
            patientServiceSessionId: resolvedMeta.patientServiceSessionId,
            professionalServiceId: resolvedMeta.professionalServiceId,
          }
        : {}),
      ...(confirmationStatus !== undefined
        ? { confirmationStatus }
        : becameCompleted
          ? { confirmationStatus: AppointmentConfirmationStatus.CONFIRMED }
          : {}),
    },
  });

  let completionEffects: AppointmentCompletionEffects | undefined;

  if (becameCompleted) {
    const tz = timezoneAtBooking ?? existing.timezoneAtBooking;
    try {
      completionEffects = await runAppointmentCompletionFinanceEffects({
        id: appointmentId,
        patientId: nextPatientId,
        professionalUserId: userId,
        startAt: nextStart,
        timezoneAtBooking: tz,
      });
    } catch (err) {
      console.error("[appointment] efeitos financeiros ao concluir:", err);
    }
  }

  scheduleGoogleCalendarPush(userId, appointmentId);

  return {
    success: true,
    data: { id: appointmentId, becameCompleted, patientId: nextPatientId, completionEffects },
  };
}

export async function cancelAppointmentForUser(
  userId: string,
  input: unknown,
): Promise<AppointmentServiceResult<{ id: string }>> {
  const parsed = cancelAppointmentInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }

  const { appointmentId } = parsed.data;

  const existing = await prisma.appointment.findFirst({
    where: { id: appointmentId, professionalUserId: userId },
    select: { id: true },
  });
  if (!existing) {
    return { success: false, error: "Marcação não encontrada." };
  }

  await prisma.appointment.update({
    where: { id: appointmentId },
    data: { status: AppointmentStatus.CANCELLED },
  });

  scheduleGoogleCalendarPush(userId, appointmentId);

  return { success: true, data: { id: appointmentId } };
}

export async function listAppointmentsInRangeForUser(
  userId: string,
  input: unknown,
): Promise<AppointmentServiceResult<AppointmentListItem[]>> {
  const parsed = listAppointmentsRangeSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }
  const { start, end } = parsed.data;

  const rows = await prisma.appointment.findMany({
    where: {
      professionalUserId: userId,
      status: { not: AppointmentStatus.CANCELLED },
      startAt: { lt: end },
      endAt: { gt: start },
    },
    orderBy: { startAt: "asc" },
    select: {
      id: true,
      patientId: true,
      patient: { select: { name: true, agendaColor: true } },
      startAt: true,
      endAt: true,
      status: true,
      title: true,
      timezoneAtBooking: true,
      source: true,
      visitKind: true,
      careSetting: true,
      priceCents: true,
      notes: true,
      patientServiceSessionId: true,
      professionalServiceId: true,
      professionalService: { select: { name: true } },
      patientServiceSession: {
        select: {
          purchase: { select: { service: { select: { name: true } } } },
        },
      },
      confirmationStatus: true,
      evolution: { select: { id: true } },
      financialTransaction: { select: { id: true } },
    },
  });

  return {
    success: true,
    data: rows.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      patientName: appointmentPatientDisplayName({
        source: r.source,
        title: r.title,
        patientName: r.patient.name,
      }),
      patientAgendaColor: resolvePatientAgendaColor(r.patientId, r.patient.agendaColor),
      startAt: r.startAt,
      endAt: r.endAt,
      status: r.status,
      title: r.title,
      timezoneAtBooking: r.timezoneAtBooking,
      source: r.source,
      visitKind: r.visitKind,
      careSetting: r.careSetting,
      priceCents: r.priceCents,
      notes: r.notes,
      patientServiceSessionId: r.patientServiceSessionId,
      professionalServiceId: r.professionalServiceId,
      serviceName:
        r.professionalService?.name ??
        r.patientServiceSession?.purchase.service.name ??
        null,
      hasFinanceIncome: Boolean(r.financialTransaction),
      confirmationStatus: r.confirmationStatus,
      evolutionId: r.evolution?.id ?? null,
      hasEvolution: Boolean(r.evolution),
    })),
  };
}

export async function listAppointmentPatientsForUser(
  userId: string,
): Promise<AppointmentServiceResult<Array<{ id: string; name: string }>>> {
  const patients = await prisma.patient.findMany({
    where: { userId, ...clinicalPatientWhere },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return { success: true, data: patients };
}
