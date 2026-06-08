"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { AppointmentSource, AppointmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { sanitizeText } from "@/lib/sanitize";
import { findAppointmentOverlap } from "@/lib/appointment-availability";
import { onAppointmentMarkedCompleted } from "@/lib/finance/reconcile-session";
import { DEFAULT_SCHEDULE_TIMEZONE } from "@/lib/schedule-temporal-parse";
import { syncAppointmentWithGoogleCalendar } from "@/lib/google-calendar-sync";
import {
  formatSuggestedSlotsMessage,
  suggestAlternativeSlots,
  type SuggestedSlot,
} from "@/lib/appointment-suggested-slots";

async function getAuthenticatedUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return null;
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
    },
    select: { id: true },
  });

  return dbUser?.id ?? null;
}

async function assertPatientOwnedByProfessional(
  patientId: string,
  professionalUserId: string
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

const appointmentSourceSchema = z.enum(["MANUAL", "VOICE", "OCR", "GOOGLE_SYNC"]);
const appointmentStatusSchema = z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]);

const createAppointmentSchema = z
  .object({
    patientId: z.string().min(1).optional(),
    /** Primeira consulta: paciente ainda sem ficha/evolução — cria registo mínimo no Prisma. */
    newPatientName: z.string().min(1).max(200).optional(),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    timezoneAtBooking: z.string().min(1).max(64).optional(),
    source: appointmentSourceSchema.optional(),
    title: z.string().max(500).optional(),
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

const updateAppointmentSchema = z
  .object({
    appointmentId: z.string().min(1),
    patientId: z.string().min(1).optional(),
    /** Corrige grafia do paciente ligado à marcação (sem trocar de ficha). */
    newPatientName: z.string().min(2).max(200).optional(),
    startAt: z.coerce.date().optional(),
    endAt: z.coerce.date().optional(),
    status: appointmentStatusSchema.optional(),
    title: z.string().max(500).nullable().optional(),
    timezoneAtBooking: z.string().min(1).max(64).optional(),
  })
  .refine(
    (d) => {
      if (d.startAt && d.endAt) {
        return d.endAt.getTime() > d.startAt.getTime();
      }
      return true;
    },
    { message: "endAt deve ser posterior a startAt.", path: ["endAt"] }
  );

const cancelAppointmentSchema = z.object({
  appointmentId: z.string().min(1),
});

const listRangeSchema = z
  .object({
    start: z.coerce.date(),
    end: z.coerce.date(),
  })
  .refine((d) => d.end.getTime() > d.start.getTime(), {
    message: "Intervalo inválido.",
    path: ["end"],
  });

export type AppointmentActionResult<T = unknown> =
  | { success: true; data?: T }
  | { success: false; error: string; suggestedSlots?: SuggestedSlot[] };

export async function createAppointment(
  input: unknown
): Promise<AppointmentActionResult<{ id: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const parsed = createAppointmentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }

  const { patientId, newPatientName, startAt, endAt, timezoneAtBooking, source, title } =
    parsed.data;
  const tz = timezoneAtBooking ?? DEFAULT_SCHEDULE_TIMEZONE;

  let resolvedPatientId: string;

  if (newPatientName?.trim()) {
    const name = sanitizeText(newPatientName.trim());
    if (name.length < 2) {
      return { success: false, error: "Nome do paciente deve ter pelo menos 2 caracteres." };
    }
    const existing = await prisma.patient.findFirst({
      where: { userId, name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) {
      resolvedPatientId = existing.id;
    } else {
      const created = await prisma.patient.create({
        data: { name, userId },
        select: { id: true },
      });
      resolvedPatientId = created.id;
      revalidatePath("/dashboard/patients");
    }
  } else {
    resolvedPatientId = patientId!;
    const own = await assertPatientOwnedByProfessional(resolvedPatientId, userId);
    if (!own.ok) {
      return { success: false, error: own.error };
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

  const row = await prisma.appointment.create({
    data: {
      professionalUserId: userId,
      patientId: resolvedPatientId,
      startAt,
      endAt,
      timezoneAtBooking: tz,
      source: source ?? AppointmentSource.MANUAL,
      title: title ? sanitizeText(title) : null,
    },
    select: { id: true },
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/agenda");

  void syncAppointmentWithGoogleCalendar(userId, row.id).catch((err) =>
    console.error("[appointment] Google Calendar sync:", err),
  );

  return { success: true, data: { id: row.id } };
}

export async function updateAppointment(
  input: unknown
): Promise<AppointmentActionResult<{ id: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const parsed = updateAppointmentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }

  const { appointmentId, patientId, newPatientName, startAt, endAt, status, title, timezoneAtBooking } =
    parsed.data;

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
    await prisma.patient.update({
      where: { id: nextPatientId },
      data: { name },
    });
    revalidatePath("/dashboard/patients");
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
    },
  });

  if (becameCompleted) {
    const tz = timezoneAtBooking ?? existing.timezoneAtBooking;
    void onAppointmentMarkedCompleted({
      id: appointmentId,
      patientId: nextPatientId,
      professionalUserId: userId,
      startAt: nextStart,
      timezoneAtBooking: tz,
    }).catch((err) => console.error("[appointment] consumo de sessão (financeiro):", err));
    revalidatePath("/dashboard/finances");
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/agenda");

  void syncAppointmentWithGoogleCalendar(userId, appointmentId).catch((err) =>
    console.error("[appointment] Google Calendar sync (update):", err),
  );

  return { success: true, data: { id: appointmentId } };
}

export async function cancelAppointment(
  input: unknown
): Promise<AppointmentActionResult<{ id: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const parsed = cancelAppointmentSchema.safeParse(input);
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

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/agenda");

  void syncAppointmentWithGoogleCalendar(userId, appointmentId).catch((err) =>
    console.error("[appointment] Google Calendar sync (cancel):", err),
  );

  return { success: true, data: { id: appointmentId } };
}

export async function listAppointmentsInRange(
  input: unknown
): Promise<
  AppointmentActionResult<
    Array<{
      id: string;
      patientId: string;
      patientName: string;
      startAt: Date;
      endAt: Date;
      status: AppointmentStatus;
      title: string | null;
    }>
  >
> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const parsed = listRangeSchema.safeParse(input);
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
      patient: {
        select: { name: true },
      },
      startAt: true,
      endAt: true,
      status: true,
      title: true,
    },
  });

  return {
    success: true,
    data: rows.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      patientName: r.patient.name,
      startAt: r.startAt,
      endAt: r.endAt,
      status: r.status,
      title: r.title,
    })),
  };
}

export async function listAppointmentPatients(): Promise<
  AppointmentActionResult<Array<{ id: string; name: string }>>
> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const patients = await prisma.patient.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return { success: true, data: patients };
}
