"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import {
  getGoogleCalendarConnectPath,
  resolveGoogleCalendarConnectionStatus,
  syncAppointmentWithGoogleCalendar,
} from "@/lib/google-calendar-sync";
import { GOOGLE_OAUTH_REVOKED_MESSAGE, invalidateGoogleOAuthAccount } from "@/lib/google-oauth-tokens";
import { importEventsFromGoogleCalendar } from "@/lib/google-calendar-import";
import { runGoogleCalendarBidirectionalSync } from "@/lib/google-calendar-bidirectional";
import { getGoogleOAuthEnvDiagnostics, isGoogleOAuthConfigured } from "@/lib/google-oauth-link";
import {
  canUseGoogleCalendarIntegration,
  GOOGLE_CALENDAR_INTEGRATION_ROLLOUT_MESSAGE,
} from "@/lib/google-calendar-access";

async function getProfessionalUser(): Promise<{ id: string; email: string | null } | null> {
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
    select: { id: true, email: true },
  });
  return dbUser ?? null;
}

export async function getAgendaGoogleCalendarStatus(): Promise<{
  success: boolean;
  connected?: boolean;
  hasCalendarScope?: boolean;
  needsReconnect?: boolean;
  oauthConfigured?: boolean;
  integrationEnabled?: boolean;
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
      integrationEnabled: false,
      connected: false,
      hasCalendarScope: false,
      message:
        "Integração Google não configurada no servidor (AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET / AUTH_SECRET).",
      connectPath: getGoogleCalendarConnectPath(),
    };
  }

  const dbUser = await getProfessionalUser();
  if (!dbUser) {
    return { success: false, error: "Não autenticado." };
  }

  const integrationEnabled = canUseGoogleCalendarIntegration(dbUser.email);
  if (!integrationEnabled) {
    return {
      success: true,
      oauthConfigured: true,
      integrationEnabled: false,
      connected: false,
      hasCalendarScope: false,
      lastSyncedAt: null,
      message: GOOGLE_CALENDAR_INTEGRATION_ROLLOUT_MESSAGE,
    };
  }

  const status = await resolveGoogleCalendarConnectionStatus(dbUser.id);
  const user = await prisma.user.findUnique({
    where: { id: dbUser.id },
    select: { googleCalendarLastSyncedAt: true },
  });

  return {
    success: true,
    oauthConfigured: true,
    integrationEnabled: true,
    connected: status.connected,
    hasCalendarScope: status.hasCalendarScope,
    needsReconnect: status.needsReconnect,
    lastSyncedAt: user?.googleCalendarLastSyncedAt?.toISOString() ?? null,
    message: status.message,
    connectPath: getGoogleCalendarConnectPath(),
  };
}

/** Desliga Google Agenda (limpa tokens) — útil antes de gravar demo ou após revogar no Google. */
export async function disconnectGoogleCalendar(): Promise<{
  success: boolean;
  error?: string;
}> {
  const dbUser = await getProfessionalUser();
  if (!dbUser) {
    return { success: false, error: "Não autenticado." };
  }
  if (!canUseGoogleCalendarIntegration(dbUser.email)) {
    return { success: false, error: GOOGLE_CALENDAR_INTEGRATION_ROLLOUT_MESSAGE };
  }

  await invalidateGoogleOAuthAccount(dbUser.id);
  revalidatePath("/dashboard/agenda");

  return {
    success: true,
  };
}

export async function syncAppointmentToGoogleCalendar(appointmentId: string): Promise<{
  success: boolean;
  eventId?: string;
  error?: string;
}> {
  const dbUser = await getProfessionalUser();
  if (!dbUser) {
    return { success: false, error: "Não autenticado." };
  }
  if (!canUseGoogleCalendarIntegration(dbUser.email)) {
    return { success: false, error: GOOGLE_CALENDAR_INTEGRATION_ROLLOUT_MESSAGE };
  }
  try {
    const result = await syncAppointmentWithGoogleCalendar(dbUser.id, appointmentId);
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
  const dbUser = await getProfessionalUser();
  if (!dbUser) {
    return { success: false, error: "Não autenticado." };
  }
  if (!canUseGoogleCalendarIntegration(dbUser.email)) {
    return { success: false, error: GOOGLE_CALENDAR_INTEGRATION_ROLLOUT_MESSAGE };
  }
  try {
    const result = await importEventsFromGoogleCalendar(dbUser.id);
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
  const dbUser = await getProfessionalUser();
  if (!dbUser) {
    return { success: false, error: "Não autenticado." };
  }
  if (!canUseGoogleCalendarIntegration(dbUser.email)) {
    return { success: false, error: GOOGLE_CALENDAR_INTEGRATION_ROLLOUT_MESSAGE };
  }
  try {
    const result = await runGoogleCalendarBidirectionalSync(dbUser.id);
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
    if (e instanceof Error && e.message.includes(GOOGLE_OAUTH_REVOKED_MESSAGE)) {
      revalidatePath("/dashboard/agenda");
    }
    return {
      success: false,
      error: e instanceof Error ? e.message : "Erro na sincronização com Google Agenda.",
    };
  }
}
