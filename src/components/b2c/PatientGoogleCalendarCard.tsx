"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  disconnectPatientGoogleCalendar,
  getPatientGoogleCalendarStatus,
} from "@/app/actions/patient-google-calendar";

const MESSAGES: Record<string, { type: "ok" | "err"; text: string }> = {
  patient_connected: {
    type: "ok",
    text: "Google Agenda conectada. Consultas futuras foram enviadas para o seu calendário.",
  },
  denied: { type: "err", text: "Permissão do Google Agenda não concedida." },
  invalid: { type: "err", text: "Não foi possível concluir a ligação. Tente de novo." },
  forbidden: { type: "err", text: "Esta ligação não corresponde à sua conta." },
  unconfigured: { type: "err", text: "Google Agenda ainda não está configurada neste ambiente." },
  failed: { type: "err", text: "Falha ao conectar o Google Agenda." },
  rate_limited: { type: "err", text: "Muitas tentativas. Espere um minuto e tente de novo." },
  no_token: { type: "err", text: "O Google não devolveu autorização de calendário." },
};

export function PatientGoogleCalendarCard() {
  const searchParams = useSearchParams();
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await getPatientGoogleCalendarStatus();
    if (res.success) setConnected(res.connected && res.hasCalendarScope);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const code = searchParams.get("google");
    if (!code || !MESSAGES[code]) return;
    const msg = MESSAGES[code]!;
    if (msg.type === "ok") toast.success(msg.text);
    else toast.error(msg.text);
  }, [searchParams]);

  async function disconnect() {
    setBusy(true);
    try {
      const res = await disconnectPatientGoogleCalendar();
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      setConnected(false);
      toast.success("Google Agenda desconectada. Eventos já criados permanecem no calendário.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-4">
      <p className="text-sm font-medium text-foreground">Google Agenda</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {connected
          ? "Suas consultas no AI.Evolui entram e saem da sua Google Agenda em tempo real, junto com a agenda do profissional."
          : "Conecte sua conta Google para receber cada consulta também no Google Agenda."}
      </p>
      <div className="mt-3">
        {connected ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void disconnect()}
            className="inline-flex min-h-[2.75rem] items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium"
          >
            {busy ? "Desconectando…" : "Desconectar Google Agenda"}
          </button>
        ) : (
          <a
            href="/api/integrations/google/patient/start"
            className="inline-flex min-h-[2.75rem] items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Conectar Google Agenda
          </a>
        )}
      </div>
    </div>
  );
}
