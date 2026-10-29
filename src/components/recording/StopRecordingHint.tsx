"use client";

import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export type StopRecordingHintVariant = "evolution" | "patient" | "agenda" | "finance";

/** Texto por função: o que fica salvo ao tocar no botão vermelho. */
const COPY: Record<StopRecordingHintVariant, { lead: string; countdown: string }> = {
  evolution: {
    lead: "A sua evolução fica salva",
    countdown: "Finalizando automaticamente e gerando a evolução",
  },
  patient: {
    lead: "A sua consulta fica salva",
    countdown: "Finalizando automaticamente e enviando a sua consulta",
  },
  agenda: {
    lead: "A sua agenda fica atualizada",
    countdown: "Finalizando automaticamente e aplicando o comando",
  },
  finance: {
    lead: "O seu lançamento fica salvo",
    countdown: "Finalizando automaticamente e salvando o lançamento",
  },
};

const NEAR_LIMIT_SECONDS = 15;

export type StopRecordingHintProps = {
  /** Complemento específico da tela — ex.: "no seu mapa de saúde". */
  actionLabel?: string;
  variant: StopRecordingHintVariant;
  /** Duração atual e teto — usados só para o contador do limite. */
  elapsedSeconds: number;
  maxSeconds: number;
  /** Enquanto a gravação está em pausa a dica desaparece (o botão não está vermelho). */
  paused?: boolean;
  /** Seta apontando para o botão redondo (desligar em layouts em linha). */
  arrow?: boolean;
  className?: string;
};

/**
 * Dica visual acima do botão vermelho de gravação.
 * Puramente estética e sem estado: não captura cliques, não toca no MediaRecorder.
 */
export function StopRecordingHint({
  actionLabel,
  variant,
  elapsedSeconds,
  maxSeconds,
  paused = false,
  arrow = true,
  className,
}: StopRecordingHintProps) {
  const copy = COPY[variant];
  const secondsLeft = maxSeconds > 0 ? Math.max(0, maxSeconds - elapsedSeconds) : null;
  const nearLimit = secondsLeft !== null && secondsLeft <= NEAR_LIMIT_SECONDS;

  if (paused) return null;

  if (nearLimit) {
    return (
      <div
        className={cn(
          "pointer-events-none w-full max-w-sm rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-center",
          className,
        )}
        role="status"
        aria-live="polite"
      >
        <p className="text-xs font-medium text-warning">
          {copy.countdown} em {secondsLeft}s
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "pointer-events-none relative w-full max-w-sm rounded-xl border border-destructive/30 bg-background/95 px-3 py-2.5 text-center shadow-[var(--shadow-elevation-2)] backdrop-blur-sm",
        className,
      )}
      role="note"
    >
      <p className="text-sm font-semibold leading-snug text-foreground">
        {copy.lead}
        {actionLabel ? <span className="font-normal text-muted-foreground"> · {actionLabel}</span> : null}
      </p>
      <p className="mt-1 text-xs leading-snug text-muted-foreground">
        Quando terminar de gravar, toque no <span className="font-semibold text-destructive">botão vermelho</span> para
        salvar.
      </p>
      {arrow ? (
        <>
          <span
            className="absolute -bottom-[9px] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[9px] border-t-[9px] border-x-transparent border-t-destructive/50"
            aria-hidden
          />
          <ArrowUp
            className="mx-auto mt-1 -mb-2 h-4 w-4 animate-bounce text-destructive motion-reduce:animate-none"
            aria-hidden
          />
        </>
      ) : null}
    </div>
  );
}
