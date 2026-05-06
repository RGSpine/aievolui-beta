"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { AppointmentSource, AppointmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { sanitizeText } from "@/lib/sanitize";
import { findAppointmentOverlap } from "@/lib/appointment-availability";
import { DEFAULT_SCHEDULE_TIMEZONE } from "@/lib/schedule-temporal-parse";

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

const appointmentSourceSchema = z.enum(["MANUAL", "VOICE", "GOOGLE_SYNC"]);
const appointmentStatusSchema = z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]);

const createAppointmentSchema = z
  .object({
    patientId: z.string().min(1),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    timezoneAtBooking: z.string().min(1).max(64).optional(),
    source: appointmentSourceSchema.optional(),
    title: z.string().max(500).optional(),
  })
  .refine((d) => d.endAt.getTime() > d.startAt.getTime(), {
    message: "endAt deve ser posterior a startAt.",
    path: ["endAt"],
  });

const updateAppointmentSchema = z
  .object({
    appointmentId: z.string().min(1),
    patientId: z.string().min(1).optional(),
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
  | { success: false; error: string };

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

  const { patientId, startAt, endAt, timezoneAtBooking, source, title } = parsed.data;
  const tz = timezoneAtBooking ?? DEFAULT_SCHEDULE_TIMEZONE;

  const own = await assertPatientOwnedByProfessional(patientId, userId);
  if (!own.ok) {
    return { success: false, error: own.error };
  }

  const overlap = await findAppointmentOverlap(userId, startAt, endAt);
  if (overlap.overlapping) {
    return {
      success: false,
      error: "Horário indisponível (conflito com outra marcação).",
    };
  }

  const row = await prisma.appointment.create({
    data: {
      professionalUserId: userId,
      patientId,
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

  const { appointmentId, patientId, startAt, endAt, status, title, timezoneAtBooking } =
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

  const nextStart = startAt ?? existing.startAt;
  const nextEnd = endAt ?? existing.endAt;

  if (nextEnd.getTime() <= nextStart.getTime()) {
    return { success: false, error: "endAt deve ser posterior a startAt." };
  }

  const willBeActive =
    (status ?? existing.status) !== AppointmentStatus.CANCELLED;

  if (willBeActive) {
    const overlap = await findAppointmentOverlap(userId, nextStart, nextEnd, {
      excludeAppointmentId: appointmentId,
    });
    if (overlap.overlapping) {
      return {
        success: false,
        error: "Horário indisponível (conflito com outra marcação).",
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

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/agenda");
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
