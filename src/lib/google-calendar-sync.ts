import { google, type calendar_v3 } from "googleapis";
import { AppointmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DateTime } from "luxon";
import { isGoogleCalendarIntegrationEnabledForUser } from "@/lib/google-calendar-access";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";
const PRIMARY_CALENDAR_ID = "primary";

export type GoogleCalendarSyncAction = "insert" | "update" | "delete" | "skip";

export type GoogleCalendarSyncResult = {
  synced: boolean;
  action?: GoogleCalendarSyncAction;
  eventId?: string;
  reason?: string;
};

function getOAuthClient() {
  const clientId = process.env.AUTH_GOOGLE_ID;
  const clientSecret = process.env.AUTH_GOOGLE_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET não configurados.");
  }
  return new google.auth.OAuth2(clientId, clientSecret);
}

async function getGoogleAccountForUser(userId: string) {
  return prisma.account.findFirst({
    where: { userId, provider: "google" },
    select: {
      access_token: true,
      refresh_token: true,
      expires_at: true,
      scope: true,
    },
  });
}

export async function getAuthorizedGoogleCalendarClient(userId: string) {
  const account = await getGoogleAccountForUser(userId);
  if (!account?.refresh_token && !account?.access_token) {
    return null;
  }

  const oauth2 = getOAuthClient();
  oauth2.setCredentials({
    access_token: account.access_token ?? undefined,
    refresh_token: account.refresh_token ?? undefined,
    expiry_date: account.expires_at ? account.expires_at * 1000 : undefined,
  });

  oauth2.on("tokens", async (tokens) => {
    if (!tokens.access_token) return;
    await prisma.account.updateMany({
      where: { userId, provider: "google" },
      data: {
        access_token: tokens.access_token,
        expires_at: tokens.expiry_date ? Math.floor(tokens.expiry_date / 1000) : undefined,
        ...(tokens.refresh_token ? { refresh_token: tokens.refresh_token } : {}),
      },
    });
  });

  return google.calendar({ version: "v3", auth: oauth2 });
}

export async function getGoogleCalendarConnectionStatus(userId: string): Promise<{
  connected: boolean;
  hasCalendarScope: boolean;
  message: string;
}> {
  const account = await getGoogleAccountForUser(userId);
  if (!account?.refresh_token && !account?.access_token) {
    return {
      connected: false,
      hasCalendarScope: false,
      message: "Conecte a conta Google para sincronizar a agenda.",
    };
  }
  const scope = account.scope ?? "";
  const hasCalendarScope = scope.includes("calendar");
  return {
    connected: true,
    hasCalendarScope,
    message: hasCalendarScope
      ? "Google Agenda ligado — marcações sincronizam com o calendário."
      : "Conta Google ligada, mas falta permissão de Calendar. Reconecte.",
  };
}

export function parseGoogleEventUpdated(updated?: string | null): Date | null {
  if (!updated) return null;
  const d = new Date(updated);
  return Number.isNaN(d.getTime()) ? null : d;
}

type AppointmentRow = {
  id: string;
  status: AppointmentStatus;
  startAt: Date;
  endAt: Date;
  timezoneAtBooking: string;
  title: string | null;
  googleCalendarEventId: string | null;
  patient: { name: string };
};

function buildEventRequestBody(appointment: AppointmentRow): calendar_v3.Schema$Event {
  const tz = appointment.timezoneAtBooking || "America/Sao_Paulo";
  const start = DateTime.fromJSDate(appointment.startAt, { zone: "utc" }).setZone(tz);
  const end = DateTime.fromJSDate(appointment.endAt, { zone: "utc" }).setZone(tz);
  const summary =
    appointment.title?.trim() || `Consulta — ${appointment.patient.name}`;
  const statusNote =
    appointment.status === AppointmentStatus.COMPLETED
      ? " (concluída no AI.Evolui)"
      : appointment.status === AppointmentStatus.CANCELLED
        ? " (cancelada no AI.Evolui)"
        : "";

  // Google Calendar: dateTime local + timeZone (sem offset no string evita ambiguidade).
  const dateTimeFmt = "yyyy-MM-dd'T'HH:mm:ss";
  return {
    summary,
    description: `AI.Evolui${statusNote}`,
    start: { dateTime: start.toFormat(dateTimeFmt), timeZone: tz },
    end: { dateTime: end.toFormat(dateTimeFmt), timeZone: tz },
  };
}

function isGoogleNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: number }).code;
  const status = (err as { response?: { status?: number } }).response?.status;
  return code === 404 || status === 404 || status === 410;
}

/**
 * Sincroniza uma marcação com o Google Calendar (criar, atualizar ou apagar).
 */
export async function syncAppointmentWithGoogleCalendar(
  userId: string,
  appointmentId: string,
): Promise<GoogleCalendarSyncResult> {
  if (!(await isGoogleCalendarIntegrationEnabledForUser(userId))) {
    return { synced: false, action: "skip", reason: "Integração Google Agenda indisponível para esta conta." };
  }

  const status = await getGoogleCalendarConnectionStatus(userId);
  if (!status.connected || !status.hasCalendarScope) {
    return { synced: false, reason: status.message };
  }

  const appointment = await prisma.appointment.findFirst({
    where: { id: appointmentId, professionalUserId: userId },
    include: { patient: { select: { name: true } } },
  });
  if (!appointment) {
    return { synced: false, reason: "Marcação não encontrada." };
  }

  const calendar = await getAuthorizedGoogleCalendarClient(userId);
  if (!calendar) {
    return { synced: false, reason: "Sem tokens Google válidos." };
  }

  if (appointment.status === AppointmentStatus.CANCELLED) {
    if (!appointment.googleCalendarEventId) {
      return { synced: true, action: "skip", reason: "Sem evento Google." };
    }
    try {
      await calendar.events.delete({
        calendarId: PRIMARY_CALENDAR_ID,
        eventId: appointment.googleCalendarEventId,
      });
    } catch (err) {
      if (!isGoogleNotFoundError(err)) {
        throw err;
      }
    }
    await prisma.appointment.update({
      where: { id: appointmentId },
      data: { googleCalendarEventId: null, googleCalendarUpdatedAt: null },
    });
    return { synced: true, action: "delete" };
  }

  const body = buildEventRequestBody(appointment);

  if (appointment.googleCalendarEventId) {
    try {
      const res = await calendar.events.update({
        calendarId: PRIMARY_CALENDAR_ID,
        eventId: appointment.googleCalendarEventId,
        requestBody: body,
      });
      const googleUpdated = parseGoogleEventUpdated(res.data.updated);
      await prisma.appointment.update({
        where: { id: appointmentId },
        data: { googleCalendarUpdatedAt: googleUpdated ?? undefined },
      });
      return {
        synced: true,
        action: "update",
        eventId: appointment.googleCalendarEventId,
      };
    } catch (err) {
      if (!isGoogleNotFoundError(err)) {
        throw err;
      }
      await prisma.appointment.update({
        where: { id: appointmentId },
        data: { googleCalendarEventId: null, googleCalendarUpdatedAt: null },
      });
    }
  }

  const res = await calendar.events.insert({
    calendarId: PRIMARY_CALENDAR_ID,
    requestBody: body,
  });

  const eventId = res.data.id;
  const googleUpdated = parseGoogleEventUpdated(res.data.updated);
  if (eventId) {
    await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        googleCalendarEventId: eventId,
        googleCalendarUpdatedAt: googleUpdated ?? undefined,
      },
    });
  }

  return { synced: true, action: "insert", eventId: eventId ?? undefined };
}

/** @deprecated Use syncAppointmentWithGoogleCalendar */
export async function tryPushAppointmentToGoogleCalendar(
  userId: string,
  appointmentId: string,
): Promise<{ pushed: boolean; eventId?: string; reason?: string }> {
  const result = await syncAppointmentWithGoogleCalendar(userId, appointmentId);
  return {
    pushed: result.synced && result.action !== "skip",
    eventId: result.eventId,
    reason: result.reason,
  };
}

export function getGoogleCalendarConnectPath(): string {
  return "/api/integrations/google/connect";
}

export { CALENDAR_SCOPE, PRIMARY_CALENDAR_ID };
