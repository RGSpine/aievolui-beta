"use client";

import { useRef, useState } from "react";
import { Loader2, Mic, Send, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RecordingDurationMarker } from "@/components/dashboard/RecordingDurationMarker";
import { getSupportedRecorderMimeOptions } from "@/lib/audio-recording-mime";
import {
  releaseMediaStream,
  startMediaRecorder,
} from "@/lib/media-recorder-safe";
import { cn } from "@/lib/utils";
import type {
  ClinicalChatEvidenceQuotaItem,
  ClinicalChatSessionMeta,
} from "@/app/actions/clinical-chat";

type PatientChatInputProps = {
  disabled?: boolean;
  sending?: boolean;
  maxAudioSeconds: number;
  evidenceQuota?: ClinicalChatEvidenceQuotaItem | null;
  sessionMeta?: ClinicalChatSessionMeta | null;
  onSend: (payload: { text: string; audioBlob?: Blob; audioDurationSec?: number }) => void;
};

export function PatientChatInput({
  disabled = false,
  sending = false,
  maxAudioSeconds,
  evidenceQuota = null,
  sessionMeta = null,
  onSend,
}: PatientChatInputProps) {
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioDurationSec, setAudioDurationSec] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartRef = useRef<number>(0);
  const mimeRef = useRef<string>("audio/webm");

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    recorder.stop();
  };

  const handleRecorderStop = () => {
    clearTimer();
    const recorder = recorderRef.current;
    recorderRef.current = null;
    releaseMediaStream(streamRef.current);
    streamRef.current = null;
    setRecording(false);

    const mime =
      recorder?.mimeType.split(";")[0]?.trim().toLowerCase() || mimeRef.current || "audio/webm";
    const blob = new Blob(chunksRef.current, { type: mime });
    const duration = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
    chunksRef.current = [];

    if (blob.size > 0) {
      setAudioBlob(blob);
      setAudioDurationSec(duration);
      setElapsed(duration);
    }
  };

  const discardAudio = () => {
    setAudioBlob(null);
    setAudioDurationSec(0);
    setElapsed(0);
  };

  const startRecording = async () => {
    if (disabled || sending) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const opts = getSupportedRecorderMimeOptions();
      const recorder = opts ? new MediaRecorder(stream, opts) : new MediaRecorder(stream);
      mimeRef.current =
        opts?.mimeType.split(";")[0]?.trim().toLowerCase() || "audio/webm";
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = handleRecorderStop;
      recorderRef.current = recorder;
      recordingStartRef.current = Date.now();
      startMediaRecorder(recorder);
      setRecording(true);
      setElapsed(0);
      clearTimer();
      timerRef.current = setInterval(() => {
        setElapsed((prev) => {
          const next = prev + 1;
          if (next >= maxAudioSeconds) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch {
      toast.error("Não foi possível acessar o microfone.");
    }
  };

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed && !audioBlob) {
      toast.error("Digite uma pergunta ou grave um áudio.");
      return;
    }
    onSend({
      text: trimmed,
      audioBlob: audioBlob ?? undefined,
      audioDurationSec: audioBlob ? audioDurationSec : undefined,
    });
    setText("");
    discardAudio();
  };

  const busy = disabled || sending;
  const canSend = !busy && (text.trim().length > 0 || !!audioBlob);

  return (
    <div className="shrink-0 border-t border-slate-200/90 bg-white/90 px-3 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90 sm:px-4 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-3xl">
        {audioBlob && !recording ? (
          <div className="mb-2.5 flex items-center justify-between rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2 text-sm dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <span className="font-medium text-emerald-900 dark:text-emerald-100">
              Áudio gravado ({audioDurationSec}s)
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={discardAudio}
              disabled={busy}
              aria-label="Descartar áudio"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ) : null}

        {recording ? (
          <div className="mb-2.5 flex items-center gap-3 rounded-xl border border-red-200/80 bg-red-50/80 px-3 py-2 dark:border-red-900/50 dark:bg-red-950/25">
            <RecordingDurationMarker elapsedSeconds={elapsed} maxSeconds={maxAudioSeconds} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={stopRecording}
              className="ml-auto"
            >
              <Square className="mr-1 h-3 w-3 fill-current" />
              Parar
            </Button>
          </div>
        ) : null}

        <div
          className={cn(
            "flex items-end gap-2 rounded-2xl border border-slate-200/90 bg-white p-2 shadow-lg shadow-slate-200/40 ring-1 ring-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:shadow-none dark:ring-slate-800",
            "focus-within:border-emerald-300 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:focus-within:border-emerald-700",
          )}
        >
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Pergunte sobre o caso deste paciente…"
            rows={1}
            disabled={busy || recording}
            className="min-h-[44px] max-h-32 flex-1 resize-none border-0 bg-transparent text-[0.9375rem] shadow-none placeholder:text-slate-400 focus-visible:ring-0 dark:placeholder:text-slate-500"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (canSend) handleSubmit();
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => (recording ? stopRecording() : void startRecording())}
            disabled={busy}
            aria-label={recording ? "Parar gravação" : "Gravar áudio"}
            className={cn(
              "shrink-0 rounded-xl",
              recording && "bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950/40",
            )}
          >
            <Mic className="h-5 w-5" />
          </Button>
          <Button
            type="button"
            size="icon"
            onClick={handleSubmit}
            disabled={!canSend}
            aria-label="Enviar mensagem"
            className="shrink-0 rounded-xl bg-gradient-to-br from-emerald-600 to-green-700 text-white shadow-md shadow-emerald-600/25 hover:from-emerald-700 hover:to-green-800 disabled:opacity-40"
          >
            {sending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </Button>
        </div>
        <p className="mt-2.5 text-center text-[11px] text-slate-400 dark:text-slate-500">
          Apoio à decisão clínica — não substitui seu julgamento profissional.
        </p>
        {sessionMeta ? (
          <p className="mt-1 text-center text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
            A IA usa as últimas {sessionMeta.aiContextMessageLimit} mensagens na conversa; o
            histórico completo fica salvo para consulta (até {sessionMeta.storedMessageLimit}{" "}
            mensagens ou {sessionMeta.retentionMonths} meses).
          </p>
        ) : null}
        {evidenceQuota && !evidenceQuota.unlimited && evidenceQuota.limitThisMonth != null ? (
          <p
            className={cn(
              "mt-1 text-center text-[11px]",
              evidenceQuota.remaining === 0
                ? "font-medium text-amber-700 dark:text-amber-400"
                : evidenceQuota.remaining != null && evidenceQuota.remaining <= 5
                  ? "text-amber-600 dark:text-amber-500"
                  : "text-slate-400 dark:text-slate-500",
            )}
          >
            Buscas de evidência este mês (UTC): {evidenceQuota.usedThisMonth}/
            {evidenceQuota.limitThisMonth}
            {evidenceQuota.remaining === 0
              ? " — limite atingido; respostas usam só o prontuário."
              : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}
