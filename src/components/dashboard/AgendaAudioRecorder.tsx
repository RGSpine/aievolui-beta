"use client";

import { useRef, useState } from "react";
import { Loader2, Mic, Pause, Play, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RecordingDurationMarker } from "@/components/dashboard/RecordingDurationMarker";
import {
  getSupportedRecorderMimeOptions,
} from "@/lib/audio-recording-mime";
import { cn } from "@/lib/utils";

export type AgendaAudioRecorderProps = {
  maxSeconds?: number;
  disabled?: boolean;
  processing?: boolean;
  processingLabel?: string;
  exampleText?: string;
  onAudioReady: (blob: Blob, durationSec: number) => void | Promise<void>;
};

/**
 * Gravação de áudio no estilo Nova Evolução (botão circular, pausa, interromper).
 * Ao parar com sucesso, chama `onAudioReady` automaticamente — sem botão «Processar».
 */
export function AgendaAudioRecorder({
  maxSeconds = 120,
  disabled = false,
  processing = false,
  processingLabel = "Processando…",
  exampleText,
  onAudioReady,
}: AgendaAudioRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedRef = useRef(0);
  const discardRef = useRef(false);
  const mimeRef = useRef("audio/webm");

  function clearTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function startTimer(recorder: MediaRecorder) {
    clearTimer();
    timerRef.current = setInterval(() => {
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
      if (elapsedRef.current >= maxSeconds) {
        toast.warning("Limite de gravação atingido", {
          description: `Máximo de ${Math.floor(maxSeconds / 60)} minuto(s) por gravação.`,
        });
        finishRecording(recorder);
      }
    }, 1000);
  }

  function finishRecording(recorder: MediaRecorder) {
    clearTimer();
    setPaused(false);
    try {
      if (recorder.state !== "inactive") recorder.stop();
    } catch {
      /* ignore */
    }
  }

  async function startRecording() {
    if (recording || processing || disabled) return;
    try {
      discardRef.current = false;
      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsed(0);
      setPaused(false);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const opts = getSupportedRecorderMimeOptions();
      const recorder = opts ? new MediaRecorder(stream, opts) : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearTimer();
        recorderRef.current = null;
        streamRef.current = null;
        setRecording(false);
        setPaused(false);

        if (discardRef.current) {
          discardRef.current = false;
          chunksRef.current = [];
          elapsedRef.current = 0;
          setElapsed(0);
          return;
        }

        const mime =
          recorder.mimeType.split(";")[0]?.trim().toLowerCase() ||
          opts?.mimeType.split(";")[0]?.trim().toLowerCase() ||
          "audio/webm";
        mimeRef.current = mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeRef.current });
        const duration = elapsedRef.current;
        chunksRef.current = [];
        elapsedRef.current = 0;
        setElapsed(0);

        if (blob.size === 0) {
          toast.error("Nenhum áudio captado. Tente gravar de novo.");
          return;
        }
        void Promise.resolve(onAudioReady(blob, duration));
      };

      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      startTimer(recorder);
    } catch {
      toast.error("Não foi possível aceder ao microfone.");
    }
  }

  function stopAndProcess() {
    const rec = recorderRef.current;
    if (!rec) return;
    finishRecording(rec);
  }

  function pauseRecording() {
    const rec = recorderRef.current;
    if (!rec || rec.state !== "recording") return;
    if (typeof rec.pause !== "function") {
      toast.error("Pausa não é suportada neste navegador.", {
        description: "Use o botão vermelho para finalizar ou interrompa a gravação.",
      });
      return;
    }
    try {
      rec.pause();
    } catch {
      toast.error("Não foi possível pausar a gravação.");
      return;
    }
    clearTimer();
    setPaused(true);
  }

  function resumeRecording() {
    const rec = recorderRef.current;
    if (!rec || rec.state !== "paused") {
      setPaused(false);
      return;
    }
    try {
      rec.resume();
    } catch {
      toast.error("Não foi possível retomar a gravação.");
      return;
    }
    setPaused(false);
    startTimer(rec);
  }

  function discardRecording() {
    discardRef.current = true;
    clearTimer();
    setPaused(false);
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
    } else {
      setRecording(false);
      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsed(0);
    }
    toast.info("Gravação interrompida", {
      description: "O áudio foi descartado. Pode gravar de novo quando quiser.",
    });
  }

  const busy = disabled || processing;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {exampleText && !recording && !processing && (
        <p className="text-xs text-slate-500 text-center w-full">{exampleText}</p>
      )}

      {processing ? (
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-600/90 shadow-lg">
            <Loader2 className="h-10 w-10 animate-spin text-white" aria-hidden />
          </div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{processingLabel}</p>
        </div>
      ) : !recording ? (
        <Button
          type="button"
          size="lg"
          disabled={busy}
          onClick={() => void startRecording()}
          className={cn(
            "h-20 w-20 rounded-full p-0 shadow-lg transition-all hover:scale-105",
            "bg-blue-600 hover:bg-blue-700 text-white border-0",
            busy && "opacity-50 pointer-events-none",
          )}
          aria-label="Iniciar gravação"
        >
          <Mic className="h-10 w-10" strokeWidth={2.25} aria-hidden />
        </Button>
      ) : (
        <div className="flex flex-col items-center gap-4 w-full">
          <div className={cn("flex flex-col items-center", !paused && "animate-pulse")}>
            <Button
              type="button"
              size="lg"
              onClick={stopAndProcess}
              className="h-20 w-20 rounded-full bg-red-600 p-0 shadow-2xl hover:bg-red-700 text-white border-0"
              aria-label="Parar e processar gravação"
            >
              <Square className="h-10 w-10" strokeWidth={2} aria-hidden />
            </Button>
            <div className="mt-3 flex flex-col items-center gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    paused ? "bg-green-500" : "bg-red-500 animate-pulse",
                  )}
                  aria-hidden
                />
                <p
                  className={cn(
                    "text-sm font-medium",
                    paused ? "text-green-600 dark:text-green-400" : "text-red-500 dark:text-red-400",
                  )}
                >
                  {paused ? "Gravação em pausa" : "Gravando…"}
                </p>
              </div>
              <RecordingDurationMarker elapsedSeconds={elapsed} maxSeconds={maxSeconds} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {paused ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={resumeRecording}
                  className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-slate-100 dark:bg-white dark:text-black dark:hover:bg-slate-100 [&_svg]:text-black"
                >
                  <Play className="h-4 w-4 shrink-0" aria-hidden />
                  Continuar gravação
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={discardRecording}
                  className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-slate-100 dark:bg-white dark:text-black dark:hover:bg-slate-100"
                >
                  Descartar o que foi gravado
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={pauseRecording}
                  className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-slate-100 dark:bg-white dark:text-black dark:hover:bg-slate-100 [&_svg]:text-black"
                >
                  <Pause className="h-4 w-4 shrink-0" aria-hidden />
                  Pausar gravação
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={discardRecording}
                  className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-slate-100 dark:bg-white dark:text-black dark:hover:bg-slate-100"
                >
                  Interromper gravação
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
