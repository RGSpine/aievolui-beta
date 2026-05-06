"use client";

/**
 * Marcador visível do tempo de gravação (decorrer / limite do plano).
 * Usado em todas as superfícies de MediaRecorder do dashboard.
 */
export function RecordingDurationMarker({
  elapsedSeconds,
  maxSeconds,
  className = "",
}: {
  elapsedSeconds: number;
  maxSeconds: number;
  className?: string;
}) {
  const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const ss = String(elapsedSeconds % 60).padStart(2, "0");
  const maxLabel =
    maxSeconds >= 3600
      ? "∞"
      : `${String(Math.floor(maxSeconds / 60)).padStart(2, "0")}:00`;

  return (
    <output
      aria-live="polite"
      aria-label={`Tempo de gravação: ${mm} minutos e ${ss} segundos, limite ${maxLabel}`}
      className={`inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-base font-semibold tabular-nums text-slate-800 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 ${className}`}
    >
      <span>{`${mm}:${ss}`}</span>
      <span className="mx-2 text-slate-400 dark:text-slate-500" aria-hidden>
        /
      </span>
      <span className="text-slate-600 dark:text-slate-300">{maxLabel}</span>
    </output>
  );
}
