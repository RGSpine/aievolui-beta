import { getRedis } from "@/lib/redis";

/**
 * Métricas por intent do canal (Onda 2, PR 5).
 *
 * Contador em Redis por `intent` + dia, e por desfecho (`processed`,
 * `failed`, `unlinked`, `duplicate`, `undelivered`). Serve para responder
 * perguntas de operação sem abrir o banco:
 *
 * - qual intent domina o canal? (se é `b2c.health_chat`, o custo de LLM manda)
 * - qual intent falha mais? (regressão aparece aqui antes do usuário reclamar)
 * - quanto do volume é resposta não entregue? (janela fechada, rate limit)
 *
 * Sem Redis: no-op. Métrica nunca derruba processamento.
 */

const TTL_SECONDS = 40 * 24 * 60 * 60;

export type WhatsappMetricOutcome =
  | "processed"
  | "duplicate"
  | "unlinked"
  | "failed"
  | "undelivered";

function dayKey(now: Date): string {
  return now.toISOString().slice(0, 10); // YYYY-MM-DD
}

/** Intents são texto livre no bus; normalizamos para uma chave segura. */
function safeIntent(intent: string | null): string {
  if (!intent) return "unknown";
  return intent.replace(/[^a-z0-9._-]/gi, "_").slice(0, 80) || "unknown";
}

export async function recordWhatsappIntentMetric(params: {
  intent: string | null;
  outcome: WhatsappMetricOutcome;
  now?: Date;
}): Promise<void> {
  try {
    const redis = await getRedis();
    if (!redis) return;
    const day = dayKey(params.now ?? new Date());
    const intent = safeIntent(params.intent);
    const keys = [
      `wa:metric:${day}:intent:${intent}`,
      `wa:metric:${day}:outcome:${params.outcome}`,
    ];
    await Promise.all(
      keys.map(async (key) => {
        const value = await redis.incr(key);
        if (value === 1) await redis.expire(key, TTL_SECONDS);
      }),
    );
  } catch {
    // Observabilidade é melhor-esforço.
  }
}

export type WhatsappMetricsSnapshot = {
  day: string;
  intents: Record<string, number>;
  outcomes: Record<string, number>;
};

/**
 * Leitura de snapshot para painel/cron. Lista só as chaves de intent e
 * outcome do dia (nunca `KEYS *`).
 */
export async function readWhatsappMetrics(
  now: Date = new Date(),
): Promise<WhatsappMetricsSnapshot> {
  const day = dayKey(now);
  const empty: WhatsappMetricsSnapshot = { day, intents: {}, outcomes: {} };
  try {
    const redis = await getRedis();
    if (!redis) return empty;

    const result: WhatsappMetricsSnapshot = { day, intents: {}, outcomes: {} };
    for (const group of ["intent", "outcome"] as const) {
      const keys = await redis.keys(`wa:metric:${day}:${group}:*`);
      if (keys.length === 0) continue;
      const values = await redis.mget<(string | null)[]>(...keys);
      keys.forEach((key, i) => {
        const label = key.slice(`wa:metric:${day}:${group}:`.length);
        const count = Number(values[i] ?? 0);
        if (Number.isFinite(count)) {
          if (group === "intent") result.intents[label] = count;
          else result.outcomes[label] = count;
        }
      });
    }
    return result;
  } catch {
    return empty;
  }
}
