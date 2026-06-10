/** Polling do front quando POST /api/evolution devolve 202 + jobId. */

export const EVOLUTION_ASYNC_POLL_INTERVAL_MS = 3000;

function readPollMaxAttempts(): number {
  const raw =
    typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_EVOLUTION_POLL_MAX_ATTEMPTS
      : undefined;
  if (raw?.trim()) {
    const n = Number.parseInt(raw.trim(), 10);
    if (Number.isFinite(n) && n >= 50 && n <= 2000) return n;
  }
  return 400;
}

/**
 * Tentativas máximas antes de desistir no cliente (× intervalo ≈ tempo de espera).
 * Omisso 400×3s ≈ 20 min. Override: `NEXT_PUBLIC_EVOLUTION_POLL_MAX_ATTEMPTS` (50–2000).
 */
export const EVOLUTION_ASYNC_POLL_MAX_ATTEMPTS = readPollMaxAttempts();

export async function pollEvolutionJobUntilDone(
  jobId: string,
  signal?: AbortSignal,
): Promise<unknown> {
  for (let attempt = 0; attempt < EVOLUTION_ASYNC_POLL_MAX_ATTEMPTS; attempt++) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    const statusResponse = await fetch(`/api/evolution/jobs/${jobId}`, {
      method: "GET",
      signal,
    });
    const statusData: Record<string, unknown> = await statusResponse.json().catch(() => ({}));
    if (!statusResponse.ok) {
      throw new Error(
        typeof statusData.error === "string"
          ? statusData.error
          : "Erro ao consultar job de áudio.",
      );
    }
    if (statusData.status === "SUCCEEDED" && statusData.result !== undefined) {
      return statusData.result;
    }
    if (statusData.status === "FAILED") {
      throw new Error(
        typeof statusData.error === "string"
          ? statusData.error
          : "Falha no processamento assíncrono.",
      );
    }
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    await new Promise((resolve) => setTimeout(resolve, EVOLUTION_ASYNC_POLL_INTERVAL_MS));
  }
  const waitedMin = Math.round(
    (EVOLUTION_ASYNC_POLL_MAX_ATTEMPTS * EVOLUTION_ASYNC_POLL_INTERVAL_MS) / 60_000,
  );
  throw new Error(
    `O processamento no servidor ainda não terminou dentro do tempo máximo de espera deste navegador (~${waitedMin} min). O job pode continuar em segundo plano — recarregue a página mais tarde ou fale com o suporte se o problema persistir.`,
  );
}
