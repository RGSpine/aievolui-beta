"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, Pause, Play, RotateCcw, Square, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RecordingDurationMarker } from "@/components/dashboard/RecordingDurationMarker";
import {
  isMediaRecorderPauseSupported,
  releaseMediaStream,
  startMediaRecorder,
  stopMediaRecorderSafely,
} from "@/lib/media-recorder-safe";
import { getSupportedRecorderMimeOptions } from "@/lib/audio-recording-mime";
import { PlanLimitUpgradeModal } from "@/components/PlanLimitUpgradeModal";
import {
  StopRecordingHint,
  type StopRecordingHintVariant,
} from "@/components/recording/StopRecordingHint";
import { formatAudioLimitPhraseFromSeconds } from "@/lib/plan-limits";
import type { PlanType } from "@/lib/plan-limits";
import { requestScreenWakeLock, type ScreenWakeLockHandle } from "@/lib/screen-wake-lock";
import {
  getChunkStore,
  newRecordingSessionId,
  RECORDING_SESSION_MAX_AGE_MS,
  requestPersistentStorage,
  type RecordingSession,
} from "@/lib/recording-chunk-store";
import { assembleRecordingChunks } from "@/lib/recording-assemble";
import { cn } from "@/lib/utils";

export type AgendaAudioRecorderProps = {
  maxSeconds?: number;
  disabled?: boolean;
  processing?: boolean;
  processingLabel?: string;
  onProcessingCancel?: () => void;
  exampleText?: string;
  /** Quando definido, o teto é deste uso (não abre o modal de upgrade de plano). */
  limitDescription?: string;
  onAudioReady: (blob: Blob, durationSec: number) => void | Promise<void>;
  /** Plano atual — usado no modal de upgrade ao atingir o teto de gravação. */
  currentPlan?: PlanType;
  /** Dica estética acima do botão vermelho durante a gravação. */
  stopHintAction?: string;
  stopHintVariant?: StopRecordingHintVariant;
  /**
   * Dono das gravações no armazenamento local (OPFS/IndexedDB). Sessões órfãs
   * só aparecem para quem tem o mesmo escopo — `session` no painel profissional,
   * `patient:<id>` no mapa de saúde.
   */
  storageScope?: string;
  /** Falso desliga a persistência por chunks (ex.: gravação curta de relato). */
  persistChunks?: boolean;
};

type PersistedSession = RecordingSession & { scope: string };

const SCOPE_FIELD = "healthProfileId";

function formatBytes(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${bytes} B`;
}

/**
 * Gravação de áudio no estilo Nova Evolução (botão circular, pausa, interromper).
 *
 * DIFERENÇA CRÍTICA vs. versão anterior: o áudio NÃO fica só em memória. Cada
 * timeslice de 1 s é gravado imediatamente em OPFS/IndexedDB. Se o Android matar
 * a aba — troca de app, tela apagada, chamada, pressão de memória — o que já foi
 * gravado continua no disco e aparece como "gravação recuperável" ao voltar.
 *
 * Ao parar com sucesso, remontamos os chunks e chamamos `onAudioReady`.
 */
export function AgendaAudioRecorder({
  maxSeconds = 120,
  disabled = false,
  processing = false,
  processingLabel = "Processando…",
  onProcessingCancel,
  exampleText,
  limitDescription,
  onAudioReady,
  currentPlan = "PREMIUM",
  stopHintAction,
  stopHintVariant = "patient",
  storageScope = "session",
  persistChunks = true,
}: AgendaAudioRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [pauseSupported, setPauseSupported] = useState(false);
  const [audioLimitModalOpen, setAudioLimitModalOpen] = useState(false);
  const [captureInterrupted, setCaptureInterrupted] = useState(false);
  const [assembling, setAssembling] = useState(false);
  const [recoverable, setRecoverable] = useState<PersistedSession[]>([]);
  const [storageBackend, setStorageBackend] = useState<string>("memory");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<string | null>(null);
  const seqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedRef = useRef(0);
  const discardRef = useRef(false);
  const mimeRef = useRef("audio/webm");
  /** Mantém o ecrã ligado durante a gravação — senão o Android suspende a captura. */
  const wakeLockRef = useRef<ScreenWakeLockHandle | null>(null);

  const store = persistChunks ? getChunkStore() : null;

  // ── Armazenamento: backend + sessões órfãs ─────────────────────────────────
  const refreshRecoverable = useCallback(async () => {
    if (!store) {
      setRecoverable([]);
      return;
    }
    setStorageBackend(store.backend);
    try {
      await store.prune(RECORDING_SESSION_MAX_AGE_MS);
      const sessions = await store.listSessions();
      setRecoverable(
        sessions
          .map((session) => ({ ...session, scope: session[SCOPE_FIELD] }))
          .filter((session) => session.scope === storageScope && session.chunkCount > 0),
      );
    } catch {
      setRecoverable([]);
    }
  }, [store, storageScope]);

  useEffect(() => {
    void requestPersistentStorage();
    void refreshRecoverable();
  }, [refreshRecoverable]);

  function acquireWakeLock() {
    void requestScreenWakeLock().then((handle) => {
      if (!handle) return;
      if (!recorderRef.current) {
        void handle.release();
        return;
      }
      void wakeLockRef.current?.release();
      wakeLockRef.current = handle;
    });
  }

  function releaseWakeLock() {
    const handle = wakeLockRef.current;
    wakeLockRef.current = null;
    void handle?.release();
  }

  function clearTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function resetRecordingUi() {
    clearTimer();
    releaseWakeLock();
    recorderRef.current = null;
    releaseMediaStream(streamRef.current);
    streamRef.current = null;
    sessionRef.current = null;
    seqRef.current = 0;
    elapsedRef.current = 0;
    setElapsed(0);
    setRecording(false);
    setPaused(false);
  }

  function notifyRecordingLimitReached() {
    toast.warning("Limite de gravação atingido", {
      description:
        limitDescription ??
        `Seu plano permite até ${formatAudioLimitPhraseFromSeconds(maxSeconds)} por gravação.`,
    });
    if (!limitDescription && currentPlan !== "PREMIUM") {
      setAudioLimitModalOpen(true);
    }
  }

  function startTimer(recorder: MediaRecorder) {
    clearTimer();
    timerRef.current = setInterval(() => {
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
      if (store && sessionRef.current && elapsedRef.current % 5 === 0) {
        // Heartbeat: se a aba morrer, a duração recuperada é a última conhecida.
        void store.touchSession(sessionRef.current, { elapsedSec: elapsedRef.current });
      }
      if (elapsedRef.current >= maxSeconds) {
        notifyRecordingLimitReached();
        void finishRecording(recorder);
      }
    }, 1000);
  }

  /** Remonta os chunks da sessão e entrega ao consumidor. */
  async function assembleAndDeliver(sessionId: string, durationSecHint: number) {
    if (!store) return;
    const assembled = await store.assembleSession(sessionId);
    if (!assembled) {
      toast.error("Não consegui remontar o áudio gravado.", {
        description: "Tente gravar novamente.",
      });
      await store.clearSession(sessionId);
      await refreshRecoverable();
      return;
    }
    const result = await assembleRecordingChunks([assembled.blob], assembled.meta.mimeType, {
      durationSec: durationSecHint || assembled.meta.elapsedSec,
    });
    if (result.blob.size === 0) {
      toast.error("Nenhum áudio captado. Tente gravar de novo.");
      await store.clearSession(sessionId);
      await refreshRecoverable();
      return;
    }
    try {
      await onAudioReady(result.blob, Math.round(result.durationSec ?? durationSecHint));
    } finally {
      // Só apagamos o que está em disco depois que o consumo terminou (upload ok).
      await store.clearSession(sessionId);
      await refreshRecoverable();
    }
  }

  async function finishRecording(recorder: MediaRecorder) {
    clearTimer();
    setPaused(false);
    const sessionId = sessionRef.current;
    const duration = elapsedRef.current;

    // Recorder já inativo (morte da captura): o `stop` nunca dispara — liberta aqui.
    if (recorder.state === "inactive") {
      releaseWakeLock();
      recorderRef.current = null;
      releaseMediaStream(streamRef.current);
      streamRef.current = null;
      sessionRef.current = null;
      setRecording(false);
      setPaused(false);
      setElapsed(0);
      elapsedRef.current = 0;
      setCaptureInterrupted(true);
      if (sessionId) {
        void store?.touchSession(sessionId, { elapsedSec: duration });
      }
      await refreshRecoverable();
      return;
    }

    const stopped = await stopMediaRecorderSafely(recorder);
    releaseWakeLock();
    recorderRef.current = null;
    releaseMediaStream(streamRef.current);
    streamRef.current = null;
    sessionRef.current = null;
    setRecording(false);
    if (!stopped) {
      setCaptureInterrupted(true);
      if (sessionId) void store?.touchSession(sessionId, { elapsedSec: duration });
      await refreshRecoverable();
      return;
    }
    setElapsed(0);
    elapsedRef.current = 0;

    if (discardRef.current) {
      discardRef.current = false;
      if (sessionId && store) await store.clearSession(sessionId);
      await refreshRecoverable();
      return;
    }

    if (!sessionId || !store) return;
    await store.touchSession(sessionId, { elapsedSec: duration });
    setAssembling(true);
    try {
      await assembleAndDeliver(sessionId, duration);
    } finally {
      setAssembling(false);
    }
  }

  async function startRecording() {
    if (recording || processing || disabled || assembling) return;
    try {
      discardRef.current = false;
      elapsedRef.current = 0;
      seqRef.current = 0;
      setElapsed(0);
      setPaused(false);
      setCaptureInterrupted(false);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;
      const opts = getSupportedRecorderMimeOptions();
      const recorder = opts ? new MediaRecorder(stream, opts) : new MediaRecorder(stream);
      setPauseSupported(isMediaRecorderPauseSupported(recorder));
      mimeRef.current =
        recorder.mimeType.split(";")[0]?.trim().toLowerCase() ||
        opts?.mimeType.split(";")[0]?.trim().toLowerCase() ||
        "audio/webm";

      // Sessão persistente ANTES do primeiro byte — se a aba morrer agora, o
      // sessão já existe (vazia) e é descartada pelo prune.
      let sessionId: string | null = null;
      if (store) {
        sessionId = newRecordingSessionId();
        await store.createSession({
          sessionId,
          [SCOPE_FIELD]: storageScope,
          mimeType: mimeRef.current,
        });
        sessionRef.current = sessionId;
        setStorageBackend(store.backend);
      }

      recorder.ondataavailable = (event) => {
        if (!event.data || event.data.size === 0) return;
        if (!store || !sessionId) return;
        const seq = seqRef.current;
        seqRef.current += 1;
        // Grava antes de devolver ao event loop; falha de disco não derruba a captura.
        void store.appendChunk(sessionId, seq, event.data).catch(() => undefined);
      };

      // Android: trocar de app/promover a tela apaga o stream sem disparar `stop`.
      stream.getAudioTracks().forEach((track) => {
        track.addEventListener("ended", () => {
          if (discardRef.current) return;
          setCaptureInterrupted(true);
          clearTimer();
          releaseWakeLock();
          recorderRef.current = null;
          releaseMediaStream(streamRef.current);
          streamRef.current = null;
          sessionRef.current = null;
          setRecording(false);
          setPaused(false);
          setElapsed(elapsedRef.current);
          if (sessionId) {
            void store?.touchSession(sessionId, { elapsedSec: elapsedRef.current });
          }
          void refreshRecoverable();
        });
      });

      recorder.onstop = () => {
        clearTimer();
        releaseWakeLock();
        setRecording(false);
        setPaused(false);
      };

      startMediaRecorder(recorder);
      recorderRef.current = recorder;
      setRecording(true);
      startTimer(recorder);
      acquireWakeLock();
    } catch {
      resetRecordingUi();
      setAssembling(false);
      toast.error("Não foi possível aceder ao microfone.");
    }
  }

  function stopAndProcess() {
    const rec = recorderRef.current;
    if (!rec) {
      resetRecordingUi();
      void refreshRecoverable();
      return;
    }
    void finishRecording(rec);
  }

  function pauseRecording() {
    const rec = recorderRef.current;
    if (!rec) {
      resetRecordingUi();
      return;
    }
    if (!isMediaRecorderPauseSupported(rec)) {
      toast.error("Pausa não é suportada neste dispositivo.", {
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

  async function discardRecording() {
    discardRef.current = true;
    clearTimer();
    setPaused(false);
    const sessionId = sessionRef.current;
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      const stopped = await stopMediaRecorderSafely(rec);
      if (!stopped) {
        discardRef.current = false;
        resetRecordingUi();
      }
    } else {
      resetRecordingUi();
    }
    if (sessionId && store) await store.clearSession(sessionId);
    await refreshRecoverable();
    toast.info("Gravação interrompida", {
      description: "O áudio foi descartado. Pode gravar de novo quando quiser.",
    });
  }

  async function recoverOne(session: PersistedSession) {
    if (!store || processing || assembling) return;
    setAssembling(true);
    try {
      await assembleAndDeliver(session.sessionId, session.elapsedSec);
    } finally {
      setAssembling(false);
    }
  }

  async function discardOne(session: PersistedSession) {
    if (!store) return;
    await store.clearSession(session.sessionId);
    await refreshRecoverable();
    toast.info("Gravação recuperável descartada.");
  }

  const busy = disabled || processing || assembling;
  const showRecovery = recoverable.length > 0 && !recording && !processing;

  return (
    <>
      <div className="flex w-full flex-col items-center gap-3">
        {exampleText && !recording && !processing ? (
          <p className="w-full text-center text-xs text-muted-foreground">{exampleText}</p>
        ) : null}

        {showRecovery ? (
          <div className="w-full space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2">
            {recoverable.map((session) => (
              <div key={session.sessionId} className="space-y-1.5">
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  Gravei {formatClock(session.elapsedSec)} antes de a captura parar
                  ({formatBytes(session.byteSize)} guardados neste aparelho).
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={assembling}
                    className="gap-1.5"
                    onClick={() => void recoverOne(session)}
                  >
                    {assembling ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <RotateCcw className="h-4 w-4" aria-hidden />
                    )}
                    Enviar essa gravação
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={assembling}
                    className="gap-1.5"
                    onClick={() => void discardOne(session)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                    Descartar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {captureInterrupted && recoverable.length === 0 && !recording && !processing ? (
          <div
            role="alert"
            className="w-full rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          >
            A captura de áudio foi interrompida pelo sistema (troca de app, tela
            apagada ou chamada recebida). Nada foi guardado — grave de novo e
            mantenha esta tela aberta.
          </div>
        ) : null}

        {processing || assembling ? (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/90 shadow-lg">
              <Loader2 className="h-10 w-10 animate-spin" aria-hidden />
            </div>
            <p className="text-sm font-medium text-muted-foreground dark:text-muted-foreground">
              {assembling ? "Preparando o áudio gravado…" : processingLabel}
            </p>
            {onProcessingCancel ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onProcessingCancel}
                className="gap-1.5"
              >
                <X className="h-4 w-4 shrink-0" aria-hidden />
                Cancelar processamento
              </Button>
            ) : null}
          </div>
        ) : !recording ? (
          <Button
            type="button"
            size="lg"
            disabled={busy}
            onClick={() => void startRecording()}
            className={cn(
              "h-20 w-20 rounded-full p-0 shadow-lg transition-all hover:scale-105",
              "border-0 bg-primary hover:bg-primary/90",
              busy && "pointer-events-none opacity-50",
            )}
            aria-label="Iniciar gravação"
          >
            <Mic className="h-10 w-10" strokeWidth={2.25} aria-hidden />
          </Button>
        ) : (
          <div className="flex w-full flex-col items-center gap-4">
            {stopHintAction ? (
              <StopRecordingHint
                actionLabel={stopHintAction}
                variant={stopHintVariant}
                elapsedSeconds={elapsed}
                maxSeconds={maxSeconds}
                paused={paused}
              />
            ) : null}
            <div className={cn("flex flex-col items-center", !paused && "animate-pulse")}>
              <Button
                type="button"
                size="lg"
                onClick={stopAndProcess}
                className="h-20 w-20 rounded-full border-0 bg-destructive p-0 shadow-2xl hover:bg-destructive/90"
                aria-label="Parar e processar gravação"
              >
                <Square className="h-10 w-10" strokeWidth={2} aria-hidden />
              </Button>
              <div className="mt-3 flex flex-col items-center gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "h-2.5 w-2.5 rounded-full",
                      paused ? "bg-success" : "animate-pulse bg-destructive",
                    )}
                    aria-hidden
                  />
                  <p
                    className={cn(
                      "text-sm font-medium",
                      paused ? "text-success" : "text-destructive dark:text-destructive",
                    )}
                  >
                    {paused ? "Gravação em pausa" : "Gravando…"}
                  </p>
                </div>
                <RecordingDurationMarker elapsedSeconds={elapsed} maxSeconds={maxSeconds} />
                {store ? (
                  <p className="text-[11px] text-muted-foreground">
                    Guardando neste aparelho ({storageBackend}) — sobrevive a
                    fechar o app.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {pauseSupported && paused ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={resumeRecording}
                    className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-muted dark:bg-white dark:text-black dark:hover:bg-muted [&_svg]:text-black"
                  >
                    <Play className="h-4 w-4 shrink-0" aria-hidden />
                    Continuar gravação
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void discardRecording()}
                    className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-muted dark:bg-white dark:text-black dark:hover:bg-muted"
                  >
                    Descartar o que foi gravado
                  </Button>
                </>
              ) : pauseSupported ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={pauseRecording}
                    className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-muted dark:bg-white dark:text-black dark:hover:bg-muted [&_svg]:text-black"
                  >
                    <Pause className="h-4 w-4 shrink-0" aria-hidden />
                    Pausar gravação
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void discardRecording()}
                    className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-muted dark:bg-white dark:text-black dark:hover:bg-muted"
                  >
                    Interromper gravação
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void discardRecording()}
                  className="gap-1.5 border-0 bg-white text-black shadow-sm hover:bg-muted dark:bg-white dark:text-black dark:hover:bg-muted"
                >
                  Interromper gravação
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <PlanLimitUpgradeModal
        open={audioLimitModalOpen}
        onClose={() => setAudioLimitModalOpen(false)}
        kind="audio"
        currentPlan={currentPlan}
        audioSeconds={maxSeconds}
      />
    </>
  );
}

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
