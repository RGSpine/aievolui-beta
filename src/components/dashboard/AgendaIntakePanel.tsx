"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fileExtensionForAudioBlob } from "@/lib/audio-recording-mime";
import {
  disconnectGoogleCalendar,
  getAgendaGoogleCalendarStatus,
  importGoogleCalendarToAgenda,
  runFullGoogleCalendarSync,
} from "@/app/actions/google-calendar";
import { AgendaAudioRecorder } from "@/components/dashboard/AgendaAudioRecorder";
import { AgendaMediaUploadButton } from "@/components/dashboard/AgendaMediaUploadButton";
import { UpgradeModal } from "@/components/UpgradeModal";
import { isPremiumFeaturePlanError } from "@/lib/plan-usage-banner";
import { PREMIUM_FEATURES, premiumFeatureUpsellMessage } from "@/lib/premium-feature-upsell";
import type { PlanType } from "@/lib/plan-limits";
import { cn } from "@/lib/utils";

type SuggestedSlotDto = { startUtc: string; endUtc: string; label: string };

type IntakeResponse = {
  ok?: boolean;
  created?: Array<{ id: string; patientName: string; startAt: string; endAt: string }>;
  errors?: string[];
  issues?: Array<{ message: string; suggestedSlots?: SuggestedSlotDto[] }>;
  newPatientNames?: string[];
  summary?: string | null;
  confidenceOverall?: number;
  error?: string;
};

type Props = {
  onBooked: () => void;
  outlineBtnClass?: string;
  currentPlan?: PlanType;
  maxAudioSeconds?: number;
  className?: string;
  contentClassName?: string;
};

export function AgendaIntakePanel({
  onBooked,
  outlineBtnClass,
  currentPlan = "PRO",
  maxAudioSeconds = 120,
  className,
  contentClassName,
}: Props) {
  const searchParams = useSearchParams();
  const [processing, setProcessing] = useState(false);
  const [proUpsellOpen, setProUpsellOpen] = useState(false);
  const intakeAbortRef = useRef<AbortController | null>(null);

  const [gcalConnected, setGcalConnected] = useState(false);
  const [gcalScope, setGcalScope] = useState(false);
  const [gcalNeedsReconnect, setGcalNeedsReconnect] = useState(false);
  const [gcalOAuthConfigured, setGcalOAuthConfigured] = useState(true);
  const [gcalIntegrationEnabled, setGcalIntegrationEnabled] = useState(false);
  const [gcalMessage, setGcalMessage] = useState("");
  const [gcalLastSynced, setGcalLastSynced] = useState<string | null>(null);
  const [gcalSyncing, setGcalSyncing] = useState(false);
  const [connectPath, setConnectPath] = useState("/api/integrations/google/connect");

  const loadGcal = useCallback(async () => {
    const res = await getAgendaGoogleCalendarStatus();
    if (!res.success) return;
    setGcalOAuthConfigured(res.oauthConfigured !== false);
    setGcalIntegrationEnabled(res.integrationEnabled !== false);
    setGcalConnected(!!res.connected);
    setGcalScope(!!res.hasCalendarScope);
    setGcalNeedsReconnect(!!res.needsReconnect);
    setGcalMessage(res.message ?? "");
    setGcalLastSynced(res.lastSyncedAt ?? null);
    if (res.connectPath) setConnectPath(res.connectPath);
  }, []);

  async function handleImportGoogle() {
    setGcalSyncing(true);
    try {
      const res = await importGoogleCalendarToAgenda();
      if (!res.success) {
        toast.error(res.error ?? "Falha ao importar.");
        return;
      }
      const parts = [
        res.imported ? `${res.imported} importada(s)` : null,
        res.updated ? `${res.updated} atualizada(s)` : null,
        res.skipped ? `${res.skipped} ignorada(s)` : null,
      ].filter(Boolean);
      toast.success(parts.length > 0 ? `Google Agenda: ${parts.join(", ")}.` : "Nada novo para importar.");
      if (res.errors?.length) {
        const msg = res.errors.slice(0, 3).join(" · ");
        toast.message(msg, { duration: 10_000 });
        if (msg.toLowerCase().includes("reconectar")) void loadGcal();
      }
      onBooked();
      void loadGcal();
    } finally {
      setGcalSyncing(false);
    }
  }

  async function handleFullSync() {
    setGcalSyncing(true);
    try {
      const res = await runFullGoogleCalendarSync();
      if (!res.success) {
        toast.error(res.error ?? "Falha na sincronização.");
        return;
      }
      toast.success(
        `Sync concluída: ${res.imported ?? 0} import., ${res.updated ?? 0} atual., ${res.pushed ?? 0} enviada(s) ao Google.`,
      );
      if (res.errors?.length) {
        const msg = res.errors.slice(0, 3).join(" · ");
        toast.message(msg, { duration: 10_000 });
        if (
          msg.toLowerCase().includes("reconectar") ||
          msg.toLowerCase().includes("invalid authentication")
        ) {
          void loadGcal();
        }
      }
      onBooked();
      void loadGcal();
    } finally {
      setGcalSyncing(false);
    }
  }

  async function handleDisconnectGoogle() {
    const res = await disconnectGoogleCalendar();
    if (!res.success) {
      toast.error(res.error ?? "Não foi possível desligar o Google Agenda.");
      return;
    }
    toast.success("Google Agenda desligado. Clique em Conectar Google para autorizar de novo.");
    void loadGcal();
  }

  const showGoogleConnect =
    gcalOAuthConfigured && (!gcalConnected || !gcalScope || gcalNeedsReconnect);
  const showGoogleSync =
    gcalOAuthConfigured && gcalConnected && gcalScope && !gcalNeedsReconnect;

  useEffect(() => {
    void loadGcal();
  }, [loadGcal]);

  useEffect(() => {
    const google = searchParams.get("google");
    if (!google) return;
    if (google === "connected") {
      toast.success("Conta Google ligada. Novas marcações podem ser enviadas ao Google Agenda.");
      void loadGcal();
    } else if (google === "unconfigured") {
      toast.error("Integração Google não está configurada no servidor.");
    } else if (google === "no_user") {
      toast.error("Utilizador não encontrado. Tente iniciar sessão novamente.");
    } else if (google === "integration_disabled") {
      toast.message(
        "A ligação com o Google Agenda ainda está em fase de testes internos. Em breve estará disponível.",
        { duration: 8000 },
      );
    }
  }, [searchParams]);

  async function submitIntake(formData: FormData) {
    intakeAbortRef.current?.abort();
    const abortController = new AbortController();
    intakeAbortRef.current = abortController;
    setProcessing(true);
    try {
      const res = await fetch("/api/agenda/intake", {
        method: "POST",
        body: formData,
        signal: abortController.signal,
      });
      const data = (await res.json()) as IntakeResponse;
      if (!res.ok) {
        toast.error(data.error ?? "Falha ao processar agendamento.");
        if (isPremiumFeaturePlanError(data.error)) {
          setProUpsellOpen(true);
        }
        if (data.summary) toast.message(data.summary);
        return;
      }
      const n = data.created?.length ?? 0;
      if (n > 0) {
        const newNames = data.newPatientNames?.filter(Boolean) ?? [];
        toast.success(
          n === 1
            ? `Marcação criada: ${data.created![0]!.patientName}`
            : `${n} marcações criadas.`,
        );
        if (newNames.length > 0) {
          toast.message(
            newNames.length === 1
              ? `Paciente novo registado: ${newNames[0]}.`
              : `Pacientes novos registados: ${newNames.join(", ")}.`,
          );
        }
        onBooked();
      }
      if (data.errors?.length) {
        for (const err of data.errors) toast.error(err, { duration: 10_000 });
      }
      const slotHints = data.issues
        ?.flatMap((i) => i.suggestedSlots?.map((s) => s.label) ?? [])
        .filter(Boolean);
      if (slotHints?.length) {
        toast.message(`Horários livres sugeridos: ${[...new Set(slotHints)].join(", ")}`, {
          duration: 12_000,
        });
      }
      if (data.summary && n === 0 && !data.errors?.length) {
        toast.message(data.summary);
      }
      void loadGcal();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      toast.error("Erro de rede ao enviar agendamento.");
    } finally {
      if (intakeAbortRef.current === abortController) {
        intakeAbortRef.current = null;
      }
      setProcessing(false);
    }
  }

  function cancelProcessing() {
    intakeAbortRef.current?.abort();
    intakeAbortRef.current = null;
    setProcessing(false);
    toast.info("Processamento cancelado");
  }

  async function handleAudioReady(blob: Blob) {
    const mime = blob.type.split(";")[0] || "audio/webm";
    const ext = fileExtensionForAudioBlob(mime);
    const fd = new FormData();
    fd.set("mode", "audio");
    fd.set("audio", blob, `agenda.${ext}`);
    await submitIntake(fd);
  }

  async function onImageSelected(file: File) {
    const fd = new FormData();
    fd.set("mode", "image");
    fd.set("image", file);
    await submitIntake(fd);
  }

  return (
    <>
    <Card className={cn("bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 h-full flex flex-col min-h-0", className)}>
      <CardHeader className="shrink-0">
        <CardTitle>Agendar por áudio ou foto</CardTitle>
        <CardDescription>
          Grave e pare — o agendamento é processado automaticamente. Conflitos são validados no servidor.
        </CardDescription>
      </CardHeader>
      <CardContent className={cn("space-y-5 flex-1 overflow-y-auto min-h-0", contentClassName)}>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2">
          <p className="text-sm font-medium">Google Agenda (opcional)</p>
          {gcalIntegrationEnabled ? (
            <>
              <p className="text-xs text-slate-500">{gcalMessage}</p>
              {gcalLastSynced && (
                <p className="text-xs text-slate-400">
                  Última sync automática:{" "}
                  {new Date(gcalLastSynced).toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              )}
              <div className="flex flex-wrap gap-2 items-center">
                <Badge
                  variant={showGoogleSync ? "default" : "outline"}
                  className={gcalNeedsReconnect ? "border-amber-500 text-amber-800" : undefined}
                >
                  {!gcalOAuthConfigured
                    ? "Indisponível"
                    : showGoogleSync
                      ? "Ligado"
                      : gcalNeedsReconnect
                        ? "Reconectar"
                        : "Não ligado"}
                </Badge>
                {showGoogleConnect && (
                  <Button variant="outline" size="sm" className={outlineBtnClass} asChild>
                    <a href={connectPath}>
                      {gcalNeedsReconnect ? "Reconectar Google" : "Conectar Google"}
                    </a>
                  </Button>
                )}
                {showGoogleSync && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={outlineBtnClass}
                      disabled={gcalSyncing || processing}
                      onClick={() => void handleImportGoogle()}
                    >
                      Importar do Google
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={outlineBtnClass}
                      disabled={gcalSyncing || processing}
                      onClick={() => void handleFullSync()}
                    >
                      Sincronizar tudo
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-xs text-slate-500"
                      disabled={gcalSyncing || processing}
                      onClick={() => void handleDisconnectGoogle()}
                    >
                      Desligar
                    </Button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div
              role="status"
              className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100"
            >
              <p className="font-medium">Em breve</p>
              <p className="mt-1 text-amber-800 dark:text-amber-200/90">{gcalMessage}</p>
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-4">
          <p className="text-sm font-medium text-center">Áudio</p>
          <AgendaAudioRecorder
            maxSeconds={maxAudioSeconds}
            currentPlan={currentPlan}
            disabled={processing}
            processing={processing}
            processingLabel="A processar agendamento…"
            onProcessingCancel={cancelProcessing}
            exampleText='Ex.: "Agende o Michel para a próxima segunda às 14h"'
            onAudioReady={handleAudioReady}
          />
        </div>

        <div className="space-y-2 border-t border-slate-200 dark:border-slate-700 pt-4">
          <p className="text-sm font-medium text-center">Foto de anotação / exame</p>
          <AgendaMediaUploadButton
            disabled={processing}
            processing={processing}
            onFileSelected={onImageSelected}
          />
        </div>
      </CardContent>
    </Card>

    <UpgradeModal
      open={proUpsellOpen}
      onClose={() => setProUpsellOpen(false)}
      title={PREMIUM_FEATURES["voice-agenda"].title}
      message={premiumFeatureUpsellMessage("voice-agenda")}
      upgradeLabel="Ver planos e fazer upgrade"
    />
  </>
  );
}
