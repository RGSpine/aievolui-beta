"use client";

import { useRef, useState } from "react";
import { FileUp, Loader2, Mic, X } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { AgendaAudioRecorder } from "@/components/dashboard/AgendaAudioRecorder";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  MAX_B2C_AUDIO_SECONDS,
  MAX_B2C_EXAM_FILES,
} from "@/lib/b2c/schemas";

type Props = {
  healthProfileId: string;
  profileName: string;
  onProcessed?: () => void;
  /** Quando true, omitimos o card externo (já está dentro de uma zona do mapa). */
  embedded?: boolean;
};

export function HealthIntakePanel({
  healthProfileId,
  profileName,
  onProcessed,
  embedded = false,
}: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  async function postIntake(formData: FormData) {
    formData.set("healthProfileId", healthProfileId);
    setProcessing(true);
    try {
      const response = await fetch("/api/b2c/health-intake", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        tasksCreated?: number;
        groundingWarnings?: string[];
      } | null;
      if (!response.ok) {
        toast.error(payload?.error ?? "Falha ao processar.");
        return;
      }
      toast.success(
        `Salvo na memória do mapa${
          typeof payload?.tasksCreated === "number" && payload.tasksCreated > 0
            ? ` · ${payload.tasksCreated} tarefa(s)`
            : ""
        }.`,
      );
      const warning = payload?.groundingWarnings?.[0];
      if (warning) {
        toast.message("Confira o resumo", { description: warning });
      }
      setPendingFiles([]);
      onProcessed?.();
      router.refresh();
    } catch {
      toast.error("Não foi possível enviar o arquivo.");
    } finally {
      setProcessing(false);
    }
  }

  async function handleAudio(blob: Blob) {
    const formData = new FormData();
    formData.set("mode", pendingFiles.length > 0 ? "bundle" : "audio");
    formData.set("audio", blob, "consulta.webm");
    for (const file of pendingFiles.slice(0, MAX_B2C_EXAM_FILES)) {
      formData.append("files", file, file.name);
    }
    await postIntake(formData);
  }

  async function handleExamOnly() {
    if (pendingFiles.length === 0) {
      toast.message("Escolha até 3 laudos/exames ou grave o áudio com anexos.");
      return;
    }
    const formData = new FormData();
    formData.set("mode", "exam");
    for (const file of pendingFiles.slice(0, MAX_B2C_EXAM_FILES)) {
      formData.append("files", file, file.name);
    }
    await postIntake(formData);
  }

  function addFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setPendingFiles((prev) => {
      const next = [...prev, ...Array.from(fileList)].slice(
        0,
        MAX_B2C_EXAM_FILES,
      );
      if (prev.length + fileList.length > MAX_B2C_EXAM_FILES) {
        toast.message(`Máximo de ${MAX_B2C_EXAM_FILES} arquivos por envio.`);
      }
      return next;
    });
  }

  const body = (
    <>
      {!embedded ? (
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Registrar consulta
          </h2>
          <p className="text-sm text-muted-foreground">
            Grave até {MAX_B2C_AUDIO_SECONDS / 60} minutos e anexe até{" "}
            {MAX_B2C_EXAM_FILES} laudos — tudo entra na memória de{" "}
            <strong>{profileName}</strong>.
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Para <strong>{profileName}</strong>: grave até{" "}
          {MAX_B2C_AUDIO_SECONDS / 60} min e/ou anexe até {MAX_B2C_EXAM_FILES}{" "}
          arquivos.
        </p>
      )}

      <div className="space-y-3 rounded-xl border border-border bg-background/80 p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="b2c-exam-file" className="text-foreground">
            Anexos (opcional, até {MAX_B2C_EXAM_FILES})
          </Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={processing || pendingFiles.length >= MAX_B2C_EXAM_FILES}
            className="min-h-[2.75rem]"
            onClick={() => fileRef.current?.click()}
          >
            <FileUp className="h-4 w-4" aria-hidden />
            Adicionar
          </Button>
        </div>
        <input
          ref={fileRef}
          id="b2c-exam-file"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
          className="sr-only"
          disabled={processing}
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />
        {pendingFiles.length > 0 ? (
          <ul className="space-y-1.5">
            {pendingFiles.map((file, index) => (
              <li
                key={`${file.name}-${index}`}
                className="flex min-h-[2.75rem] items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 text-sm"
              >
                <span className="truncate text-foreground">{file.name}</span>
                <button
                  type="button"
                  aria-label={`Remover ${file.name}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() =>
                    setPendingFiles((prev) =>
                      prev.filter((_, i) => i !== index),
                    )
                  }
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            Anexe laudos antes de gravar — ou envie só os arquivos sem áudio.
          </p>
        )}
        {pendingFiles.length > 0 ? (
          <Button
            type="button"
            variant="secondary"
            disabled={processing}
            className="min-h-[2.75rem] w-full"
            onClick={() => void handleExamOnly()}
          >
            {processing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : null}
            Enviar só os anexos
          </Button>
        ) : null}
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-background/80 p-3 sm:p-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <Mic className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <Label className="text-foreground">Áudio da consulta</Label>
            <p className="text-xs text-muted-foreground">
              Máx. {MAX_B2C_AUDIO_SECONDS / 60} min
              {pendingFiles.length > 0
                ? ` · enviará com ${pendingFiles.length} anexo(s)`
                : ""}
            </p>
          </div>
        </div>
        <AgendaAudioRecorder
          maxSeconds={MAX_B2C_AUDIO_SECONDS}
          processing={processing}
          processingLabel="Interpretando e salvando na memória…"
          onAudioReady={(blob) => void handleAudio(blob)}
          exampleText="Ex.: grave a orientação do médico e anexe o laudo antes de parar a gravação."
          stopHintAction="no seu mapa de saúde"
          stopHintVariant="patient"
        />
      </div>
    </>
  );

  if (embedded) {
    return <div className="space-y-5">{body}</div>;
  }

  return (
    <section className="clinical-grouped space-y-5 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-5">
      {body}
    </section>
  );
}
