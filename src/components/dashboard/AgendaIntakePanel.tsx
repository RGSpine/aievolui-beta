"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fileExtensionForAudioBlob } from "@/lib/audio-recording-mime";
import { getAgendaGoogleCalendarStatus } from "@/app/actions/google-calendar";
import { AgendaAudioRecorder } from "@/components/dashboard/AgendaAudioRecorder";
import { AgendaMediaUploadButton } from "@/components/dashboard/AgendaMediaUploadButton";

const MAX_RECORD_SEC = 120;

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
};

export function AgendaIntakePanel({ onBooked, outlineBtnClass }: Props) {
  const [processing, setProcessing] = useState(false);

  const [gcalConnected, setGcalConnected] = useState(false);
  const [gcalScope, setGcalScope] = useState(false);
  const [gcalMessage, setGcalMessage] = useState("");
  const [connectPath, setConnectPath] = useState("/api/auth/signin/google");

  const loadGcal = useCallback(async () => {
    const res = await getAgendaGoogleCalendarStatus();
    if (!res.success) return;
    setGcalConnected(!!res.connected);
    setGcalScope(!!res.hasCalendarScope);
    setGcalMessage(res.message ?? "");
    if (res.connectPath) setConnectPath(res.connectPath);
  }, []);

  useEffect(() => {
    void loadGcal();
  }, [loadGcal]);

  async function submitIntake(formData: FormData) {
    setProcessing(true);
    try {
      const res = await fetch("/api/agenda/intake", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as IntakeResponse;
      if (!res.ok) {
        toast.error(data.error ?? "Falha ao processar agendamento.");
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
    } catch {
      toast.error("Erro de rede ao enviar agendamento.");
    } finally {
      setProcessing(false);
    }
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
    <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 h-full">
      <CardHeader>
        <CardTitle>Agendar por áudio ou foto</CardTitle>
        <CardDescription>
          Grave e pare — o agendamento é processado automaticamente. Conflitos são validados no servidor.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2">
          <p className="text-sm font-medium">Google Agenda (opcional)</p>
          <p className="text-xs text-slate-500">{gcalMessage}</p>
          <div className="flex flex-wrap gap-2 items-center">
            <Badge variant={gcalConnected && gcalScope ? "default" : "outline"}>
              {gcalConnected && gcalScope ? "Ligado" : "Não ligado"}
            </Badge>
            {(!gcalConnected || !gcalScope) && (
              <Button variant="outline" size="sm" className={outlineBtnClass} asChild>
                <a href={connectPath}>Conectar Google</a>
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-4">
          <p className="text-sm font-medium text-center">Áudio</p>
          <AgendaAudioRecorder
            maxSeconds={MAX_RECORD_SEC}
            disabled={processing}
            processing={processing}
            processingLabel="A processar agendamento…"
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
  );
}
