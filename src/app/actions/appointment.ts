"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  cancelAppointmentForUser,
  createAppointmentForUser,
  listAppointmentPatientsForUser,
  listAppointmentsInRangeForUser,
  updateAppointmentForUser,
  type AppointmentListItem,
} from "@/server/services/appointments";
import type { SuggestedSlot } from "@/lib/appointment-suggested-slots";

async function getAuthenticatedUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return null;
  }

  const { prisma } = await import("@/lib/prisma");
  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
    },
    select: { id: true },
  });

  return dbUser?.id ?? null;
}

export type AppointmentActionResult<T = unknown> =
  | { success: true; data?: T }
  | { success: false; error: string; suggestedSlots?: SuggestedSlot[] };

export async function createAppointment(
  input: unknown,
): Promise<AppointmentActionResult<{ id: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const result = await createAppointmentForUser(userId, input);
  if (!result.success) {
    return {
      success: false,
      error: result.error,
      suggestedSlots: result.suggestedSlots,
    };
  }

  if (result.createdPatient) {
    revalidatePath("/dashboard/patients");
  }
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/agenda");

  return { success: true, data: result.data };
}

export async function updateAppointment(
  input: unknown,
): Promise<AppointmentActionResult<{ id: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const result = await updateAppointmentForUser(userId, input);
  if (!result.success) {
    return {
      success: false,
      error: result.error,
      suggestedSlots: result.suggestedSlots,
    };
  }

  if (result.data?.becameCompleted) {
    revalidatePath("/dashboard/finances");
  }
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/agenda");

  return { success: true, data: { id: result.data!.id } };
}

export async function cancelAppointment(
  input: unknown,
): Promise<AppointmentActionResult<{ id: string }>> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const result = await cancelAppointmentForUser(userId, input);
  if (!result.success) {
    return { success: false, error: result.error };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/agenda");

  return { success: true, data: result.data };
}

export async function listAppointmentsInRange(
  input: unknown,
): Promise<
  AppointmentActionResult<
    Array<{
      id: string;
      patientId: string;
      patientName: string;
      startAt: Date;
      endAt: Date;
      status: AppointmentListItem["status"];
      title: string | null;
    }>
  >
> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const result = await listAppointmentsInRangeForUser(userId, input);
  if (!result.success) {
    return { success: false, error: result.error };
  }

  return {
    success: true,
    data: (result.data ?? []).map(({ timezoneAtBooking: _tz, source: _src, ...rest }) => rest),
  };
}

export async function listAppointmentPatients(): Promise<
  AppointmentActionResult<Array<{ id: string; name: string }>>
> {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }

  const result = await listAppointmentPatientsForUser(userId);
  if (!result.success) {
    return { success: false, error: result.error };
  }

  return { success: true, data: result.data };
}
