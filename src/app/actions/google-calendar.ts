"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import {
  getGoogleCalendarConnectionStatus,
  getGoogleCalendarConnectPath,
  syncAppointmentWithGoogleCalendar,
} from "@/lib/google-calendar-sync";
import { importEventsFromGoogleCalendar } from "@/lib/google-calendar-import";
import { runGoogleCalendarBidirectionalSync } from "@/lib/google-calendar-bidirectional";
import { getGoogleOAuthEnvDiagnostics, isGoogleOAuthConfigured } from "@/lib/google-oauth-link";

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
  oauthConfigured?: boolean;
  lastSyncedAt?: string | null;
  message?: string;
  connectPath?: string;
  error?: string;
}> {
  const oauth = getGoogleOAuthEnvDiagnostics();
  if (!isGoogleOAuthConfigured()) {
    return {
      success: true,
      oauthConfigured: false,
      connected: false,
      hasCalendarScope: false,
      message:
        "Integração Google não configurada no servidor (AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET / AUTH_SECRET).",
      connectPath: getGoogleCalendarConnectPath(),
    };
  }

  const userId = await getProfessionalUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  const status = await getGoogleCalendarConnectionStatus(userId);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { googleCalendarLastSyncedAt: true },
  });

  return {
    success: true,
    oauthConfigured: true,
    connected: status.connected,
    hasCalendarScope: status.hasCalendarScope,
    lastSyncedAt: user?.googleCalendarLastSyncedAt?.toISOString() ?? null,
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
    const result = await syncAppointmentWithGoogleCalendar(userId, appointmentId);
    if (!result.synced || result.action === "skip") {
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

export async function importGoogleCalendarToAgenda(): Promise<{
  success: boolean;
  imported?: number;
  updated?: number;
  skipped?: number;
  cancelled?: number;
  errors?: string[];
  error?: string;
}> {
  const userId = await getProfessionalUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  try {
    const result = await importEventsFromGoogleCalendar(userId);
    revalidatePath("/dashboard/agenda");
    return {
      success: true,
      imported: result.imported,
      updated: result.updated,
      skipped: result.skipped,
      cancelled: result.cancelled,
      errors: result.errors.length > 0 ? result.errors : undefined,
    };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Erro ao importar do Google Agenda.",
    };
  }
}

export async function runFullGoogleCalendarSync(): Promise<{
  success: boolean;
  imported?: number;
  updated?: number;
  pushed?: number;
  skipped?: number;
  errors?: string[];
  error?: string;
}> {
  const userId = await getProfessionalUserId();
  if (!userId) {
    return { success: false, error: "Não autenticado." };
  }
  try {
    const result = await runGoogleCalendarBidirectionalSync(userId);
    revalidatePath("/dashboard/agenda");
    return {
      success: true,
      imported: result.import.imported,
      updated: result.import.updated,
      pushed: result.pushed,
      skipped: result.import.skipped,
      errors:
        result.import.errors.length > 0 || result.pushFailed > 0
          ? [
              ...result.import.errors,
              ...(result.pushFailed > 0
                ? [`${result.pushFailed} marcação(ões) não enviada(s) ao Google.`]
                : []),
            ]
          : undefined,
    };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Erro na sincronização com Google Agenda.",
    };
  }
}
