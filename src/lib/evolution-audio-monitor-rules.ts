/**
 * Regras puras do monitor de geração de áudio (sem DB / sem server-only).
 * Importado pela lib de servidor e pelos testes.
 */

/** Janela de avaliação do monitor de áudio. */
export const AUDIO_MONITOR_WINDOW_HOURS = 24;
/** Taxa de falha (%) que dispara alerta mesmo com pouco volume. */
export const AUDIO_MONITOR_FAIL_RATE_PCT = 30;
/** Volume mínimo de jobs terminados para a taxa de falha ser considerada. */
export const AUDIO_MONITOR_MIN_SAMPLE = 4;
/** Jobs QUEUED/PROCESSING acima disto nunca vão processar sozinhos. */
export const AUDIO_MONITOR_STUCK_MINUTES = 30;

export type AudioMonitorSnapshot = {
  windowHours: number;
  succeeded: number;
  failed: number;
  queued: number;
  processing: number;
  failRatePct: number;
  stuck: Array<{
    jobId: string;
    status: string;
    createdAt: string;
    ageMinutes: number;
    email: string | null;
  }>;
  failures: Array<{
    jobId: string;
    email: string | null;
    createdAt: string;
    error: string | null;
  }>;
};

export type AudioMonitorVerdict = {
  snapshot: AudioMonitorSnapshot;
  alert: boolean;
  reasons: string[];
};

/** Decide se a snapshot exige alerta humano. */
export function evaluateAudioMonitor(snapshot: AudioMonitorSnapshot): AudioMonitorVerdict {
  const reasons: string[] = [];
  const total = snapshot.succeeded + snapshot.failed;

  if (snapshot.stuck.length > 0) {
    reasons.push(
      `${snapshot.stuck.length} job(s) preso(s) há mais de ${AUDIO_MONITOR_STUCK_MINUTES} min`,
    );
  }
  if (total >= AUDIO_MONITOR_MIN_SAMPLE && snapshot.failRatePct >= AUDIO_MONITOR_FAIL_RATE_PCT) {
    reasons.push(
      `taxa de falha ${snapshot.failRatePct}% (${snapshot.failed}/${total}) acima de ${AUDIO_MONITOR_FAIL_RATE_PCT}%`,
    );
  }
  if (snapshot.failed >= 1 && snapshot.succeeded === 0) {
    reasons.push(
      `nenhuma evolução por áudio concluída nas últimas ${snapshot.windowHours}h (${snapshot.failed} falha(s))`,
    );
  }

  return { snapshot, alert: reasons.length > 0, reasons };
}
