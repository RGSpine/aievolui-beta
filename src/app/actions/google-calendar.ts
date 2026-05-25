"use server";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import {
  getGoogleCalendarConnectionStatus,
  getGoogleCalendarConnectPath,
  tryPushAppointmentToGoogleCalendar,
} from "@/lib/google-calendar-sync";

async function getProfessionalUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();
  if (error || !authUser) return null;
  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
    },
    select: { id: true },
  });
  return dbUser?.id ?? null;
}

export async function getAgendaGoogleCalendarStatus(): Promise<{
  success: boolean;
  connected?: boolean;
  hasCalendarScope?: boolean;
  message?: string;
  connectPath?: string;
  error?: string;
}> {
  const userId = await getProfessionalUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const status = await getGoogleCalendarConnectionStatus(userId);
  return {
    success: true,
    connected: status.connected,
    hasCalendarScope: status.hasCalendarScope,
    message: status.message,
    connectPath: getGoogleCalendarConnectPath(),
  };
}

export async function syncAppointmentToGoogleCalendar(appointmentId: string): Promise<{
  success: boolean;
  eventId?: string;
  error?: string;
}> {
  const userId = await getProfessionalUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  try {
    const result = await tryPushAppointmentToGoogleCalendar(userId, appointmentId);
    if (!result.pushed) {
      return { success: false, error: result.reason ?? "Não foi possível sincronizar." };
    }
    return { success: true, eventId: result.eventId };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Erro ao sincronizar com Google Agenda.",
    };
  }
}
