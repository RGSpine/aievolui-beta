import { after } from "next/server";
import { syncAppointmentWithGoogleCalendar } from "@/lib/google-calendar-sync";
import { logger } from "@/lib/logger";

/**
 * Enfileira push ao Google Calendar após a resposta HTTP (waitUntil no Vercel).
 * Essencial no PWA/mobile: o cliente pode desconectar antes do fim do request.
 */
export function scheduleGoogleCalendarPush(userId: string, appointmentId: string): void {
  after(async () => {
    try {
      const result = await syncAppointmentWithGoogleCalendar(userId, appointmentId);
      if (!result.synced && result.action !== "skip") {
        logger.warn("Google Calendar push falhou", {
          feature: "google-calendar-push",
          userId,
          appointmentId,
          reason: result.reason,
        });
      }
    } catch (err) {
      logger.warn("Google Calendar push erro", {
        feature: "google-calendar-push",
        userId,
        appointmentId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}
