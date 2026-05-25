import { google } from "googleapis";
import { prisma } from "@/lib/prisma";
import { DateTime } from "luxon";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";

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

async function getAuthorizedClient(userId: string) {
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

  return oauth2;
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
      ? "Google Agenda ligado — novas marcações podem ser enviadas."
      : "Conta Google ligada, mas falta permissão de Calendar. Reconecte.",
  };
}

export async function tryPushAppointmentToGoogleCalendar(
  userId: string,
  appointmentId: string,
): Promise<{ pushed: boolean; eventId?: string; reason?: string }> {
  const status = await getGoogleCalendarConnectionStatus(userId);
  if (!status.connected || !status.hasCalendarScope) {
    return { pushed: false, reason: status.message };
  }

  const appointment = await prisma.appointment.findFirst({
    where: { id: appointmentId, professionalUserId: userId },
    include: { patient: { select: { name: true } } },
  });
  if (!appointment) {
    return { pushed: false, reason: "Marcação não encontrada." };
  }
  if (appointment.googleCalendarEventId) {
    return { pushed: true, eventId: appointment.googleCalendarEventId, reason: "Já sincronizado." };
  }

  const auth = await getAuthorizedClient(userId);
  if (!auth) {
    return { pushed: false, reason: "Sem tokens Google válidos." };
  }

  const tz = appointment.timezoneAtBooking || "America/Sao_Paulo";
  const start = DateTime.fromJSDate(appointment.startAt, { zone: "utc" }).setZone(tz);
  const end = DateTime.fromJSDate(appointment.endAt, { zone: "utc" }).setZone(tz);

  const calendar = google.calendar({ version: "v3", auth });
  const title =
    appointment.title?.trim() ||
    `Consulta — ${appointment.patient.name}`;

  const res = await calendar.events.insert({
    calendarId: "primary",
    requestBody: {
      summary: title,
      description: "Criado via AI.Evolui",
      start: { dateTime: start.toISO({ suppressMilliseconds: true }), timeZone: tz },
      end: { dateTime: end.toISO({ suppressMilliseconds: true }), timeZone: tz },
    },
  });

  const eventId = res.data.id;
  if (eventId) {
    await prisma.appointment.update({
      where: { id: appointmentId },
      data: { googleCalendarEventId: eventId },
    });
  }

  return { pushed: true, eventId: eventId ?? undefined };
}

export function getGoogleCalendarConnectPath(): string {
  return `/api/auth/signin/google?callbackUrl=${encodeURIComponent("/dashboard/agenda")}`;
}

export { CALENDAR_SCOPE };
