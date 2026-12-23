"use client";

import { useEffect, useRef, useState } from "react";
import { FileUp, Loader2, Mic, Users, X } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { AgendaAudioRecorder } from "@/components/dashboard/AgendaAudioRecorder";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { requestPersistentStorage } from "@/lib/recording-chunk-store";
import {
  B2C_LONG_RECORDING_HINT_SECONDS,
  MAX_B2C_AUDIO_SECONDS,
  MAX_B2C_EXAM_FILES,
} from "@/lib/b2c/schemas";

/** Envio do áudio curto: acima disso, o mesmo caminho usa chunks retomáveis. */
const SINGLE_POST_MAX_BYTES = 8 * 1024 * 1024;
const UPLOAD_CHUNK_BYTES = 1.5 * 1024 * 1024;

type IntakePayload = {
  error?: string;
  tasksCreated?: number;
  groundingWarnings?: string[];
};

function splitUploadBlob(blob: Blob, size: number): Blob[] {
  const parts: Blob[] = [];
  for (let start = 0; start < blob.size; start += size) {
    parts.push(blob.slice(start, Math.min(start + size, blob.size)));
  }
  return parts;
}

/**
 * Upload retomável: cada pedaço vai num POST próprio; em 409 o servidor diz
 * qual índice falta e o cliente recomeça dali — nunca do 0.
 */
async function uploadRecordingInChunks(params: {
  blob: Blob;
  mimeType: string;
  healthProfileId: string;
  durationSec: number;
  speakers: number;
  examFiles?: File[];
  onProgress?: (progress: { sentBytes: number; totalBytes: number }) => void;
}): Promise<{ ok: boolean; payload: unknown }> {
  const { blob, mimeType, healthProfileId, durationSec, speakers, examFiles = [], onProgress } =
    params;
  const uploadId = `up_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const parts = splitUploadBlob(blob, UPLOAD_CHUNK_BYTES);
  let sentBytes = 0;

  const base = () => {
    const formData = new FormData();
    formData.set("uploadId", uploadId);
    formData.set("totalChunks", String(parts.length));
    formData.set("mimeType", mimeType);
    formData.set("healthProfileId", healthProfileId);
    formData.set("durationSec", String(Math.round(durationSec)));
    formData.set("speakers", String(speakers));
    formData.set("totalBytes", String(blob.size));
    return formData;
  };

  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index]!;
    const formData = base();
    formData.set("index", String(index));
    formData.set("chunk", part, `${String(index).padStart(5, "0")}.part`);
    const response = await fetch("/api/b2c/health-intake/chunk", {
      method: "POST",
      body: formData,
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; resume?: { nextIndex: number } }
        | null;
      if (response.status === 409 && payload?.resume) {
        index = payload.resume.nextIndex - 1;
        continue;
      }
      return { ok: false, payload };
    }
    sentBytes += part.size;
    onProgress?.({ sentBytes, totalBytes: blob.size });
  }

  const finalForm = base();
  finalForm.set("index", "0");
  finalForm.set("finalize", "true");
  if (examFiles.length > 0) {
    finalForm.set("mode", "bundle");
    for (const file of examFiles) finalForm.append("files", file, file.name);
  }
  const finalResponse = await fetch("/api/b2c/health-intake/chunk", {
    method: "POST",
    body: finalForm,
  });
  const payload = await finalResponse.json().catch(() => null);
  return { ok: finalResponse.ok, payload };
}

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
  const [withCompanion, setWithCompanion] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  // Preparações antecipadas: pede armazenamento persistente ao montar o painel —
  // antes da consulta começar, para o Chrome Android não despejar os chunks.
  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  async function postIntake(formData: FormData) {
    formData.set("healthProfileId", healthProfileId);
    setProcessing(true);
    try {
      const response = await fetch("/api/b2c/health-intake", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as IntakePayload | null;
      if (!response.ok) {
        toast.error(payload?.error ?? "Falha ao processar.");
        return;
      }
      handleIntakeSuccess(payload);
    } catch {
      toast.error("Não foi possível enviar o arquivo.");
    } finally {
      setProcessing(false);
    }
  }

  function handleIntakeSuccess(payload: IntakePayload | null) {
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
  }

  async function handleAudio(blob: Blob, durationSec: number) {
    // Qualquer gravação acima de ~5 min vai por chunks retomáveis: um POST único
    // de 20 MB falha em 4G fraco e recomeça do zero. Abaixo disso, POST direto.
    if (blob.size > SINGLE_POST_MAX_BYTES) {
      setProcessing(true);
      try {
        const { ok, payload } = await uploadRecordingInChunks({
          blob,
          mimeType: blob.type || "audio/webm",
          healthProfileId,
          durationSec,
          speakers: withCompanion ? 3 : 2,
          examFiles: pendingFiles.slice(0, MAX_B2C_EXAM_FILES),
          onProgress: ({ sentBytes, totalBytes }) => {
            setUploadProgress(Math.round((sentBytes / Math.max(1, totalBytes)) * 100));
          },
        });
        if (!ok) {
          const error = (payload as { error?: string } | null)?.error;
          toast.error(error ?? "Falha ao enviar o áudio.");
          return;
        }
        handleIntakeSuccess(payload as IntakePayload);
      } catch {
        toast.error("Não foi possível enviar o áudio.");
      } finally {
        setUploadProgress(null);
        setProcessing(false);
      }
      return;
    }
    const formData = new FormData();
    formData.set("mode", pendingFiles.length > 0 ? "bundle" : "audio");
    formData.set("audio", blob, "consulta.webm");
    formData.set("durationSec", String(durationSec));
    formData.set("speakers", withCompanion ? "3" : "2");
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
            <p className="text-sm font-medium text-foreground">Áudio da consulta</p>
            <p className="text-xs text-muted-foreground">
              Até {Math.round(MAX_B2C_AUDIO_SECONDS / 60)} min — cabe a consulta
              inteira. Dividimos em partes no servidor automaticamente.
              {pendingFiles.length > 0
                ? ` Enviará com ${pendingFiles.length} anexo(s).`
                : ""}
            </p>
          </div>
        </div>
        <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--primary)]"
            checked={withCompanion}
            disabled={processing}
            onChange={(event) => setWithCompanion(event.target.checked)}
          />
          <Users className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span className="text-foreground">
            Tem acompanhante falando na consulta
          </span>
        </label>
        <p className="text-xs text-muted-foreground">
          Dica: deixe o celular entre você e o profissional e só toque no botão
          vermelho quando a consulta terminar. O processamento continua mesmo se
          você trocar de tela. A partir de{" "}
          {Math.round(B2C_LONG_RECORDING_HINT_SECONDS / 60)} min, se o navegador
          interromper, grave a continuação em outro registro.
        </p>
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <strong className="font-medium text-foreground">Antes de começar:</strong>{" "}
          mantenha esta tela aberta e acesa, em modo silencioso, com o carregador
          ligado. Não troque de app nem apague o ecrã durante a consulta — é isso
          que faz o celular cortar a captura.
        </p>
        <AgendaAudioRecorder
          maxSeconds={MAX_B2C_AUDIO_SECONDS}
          processing={processing}
          processingLabel={
            uploadProgress !== null
              ? `Enviando o áudio… ${uploadProgress}%`
              : "Transcrevendo e organizando a consulta…"
          }
          onAudioReady={(blob, durationSec) => void handleAudio(blob, durationSec)}
          stopHintAction="no seu mapa de saúde"
          stopHintVariant="patient"
          storageScope={`patient:${healthProfileId}`}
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
