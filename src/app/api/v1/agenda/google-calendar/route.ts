import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  disconnectGoogleCalendar,
  getAgendaGoogleCalendarStatus,
  importGoogleCalendarToAgenda,
  requestGoogleCalendarManualSync,
  runFullGoogleCalendarSync,
} from "@/app/actions/google-calendar";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

function gcalError(message: string) {
  if (message.includes("Não autenticado")) {
    return apiV1Error("UNAUTHORIZED", message, 401);
  }
  return apiV1Error("GOOGLE_CALENDAR_FAILED", message, 400);
}

/** Estado da integração Google Agenda (Bearer). Conectar OAuth continua na web 🌐. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/agenda/google-calendar",
  );
  if (!auth.ok) return auth.response;

  const status = await getAgendaGoogleCalendarStatus();
  if (!status.success) {
    return gcalError(status.error ?? "Falha ao obter estado Google Agenda.");
  }

  return apiV1Ok({
    connected: !!status.connected,
    hasCalendarScope: !!status.hasCalendarScope,
    needsReconnect: !!status.needsReconnect,
    oauthConfigured: status.oauthConfigured !== false,
    integrationEnabled: !!status.integrationEnabled,
    lastSyncedAt: status.lastSyncedAt ?? null,
    message: status.message ?? null,
    /** Abrir no browser (sessão web) — cookie OAuth Auth.js. */
    connectWebPath: status.connectPath ?? "/api/integrations/google/connect",
    connectWebUrlHint: "/dashboard/agenda",
    manualSyncEligible: !!status.manualSyncEligible,
    manualSyncPending: !!status.manualSyncPending,
    manualSyncEmail: status.manualSyncEmail ?? null,
  });
}

const BodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("disconnect") }),
  z.object({ action: z.literal("import") }),
  z.object({ action: z.literal("sync") }),
  z.object({
    action: z.literal("request_manual"),
    googleEmail: z.string().email().max(200),
  }),
]);

/** Ações: disconnect | import | sync | request_manual. */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/agenda/google-calendar/action",
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsed.error.issues.map((i) => i.message).join(" "),
      400,
    );
  }

  switch (parsed.data.action) {
    case "disconnect": {
      const res = await disconnectGoogleCalendar();
      if (!res.success) return gcalError(res.error ?? "Falha ao desligar.");
      return apiV1Ok({ ok: true });
    }
    case "import": {
      const res = await importGoogleCalendarToAgenda();
      if (!res.success) return gcalError(res.error ?? "Falha ao importar.");
      return apiV1Ok({
        imported: res.imported ?? 0,
        updated: res.updated ?? 0,
        skipped: res.skipped ?? 0,
        errors: res.errors ?? [],
      });
    }
    case "sync": {
      const res = await runFullGoogleCalendarSync();
      if (!res.success) return gcalError(res.error ?? "Falha ao sincronizar.");
      return apiV1Ok({
        pushed: res.pushed ?? 0,
        imported: res.imported ?? 0,
        updated: res.updated ?? 0,
        skipped: res.skipped ?? 0,
        errors: res.errors ?? [],
      });
    }
    case "request_manual": {
      const res = await requestGoogleCalendarManualSync(parsed.data.googleEmail);
      if (!res.success) return gcalError(res.error ?? "Falha no pedido manual.");
      return apiV1Ok({ message: res.message ?? null });
    }
  }
}
