/**
 * Contratos do Diretor de Marketing (Instagram).
 *
 * Fase 0 — nada aqui publica. O módulo só:
 *   1. lê sinais de produto para sugerir pauta;
 *   2. descreve o plano editorial (cadência, mix de objetivo, CTA);
 *   3. valida o rascunho antes de mandar para aprovação.
 *
 * A publicação (Graph API) vive em `src/lib/marketing/instagram/` numa fase
 * posterior, atrás de `isInstagramPublishEnabled()`.
 */

export type MarketingObjectiveKey =
  | "AWARENESS"
  | "CONSIDERATION"
  | "CONVERSION_B2C"
  | "CONVERSION_PRO";

export type MarketingFormatKey = "SINGLE_IMAGE" | "CAROUSEL" | "REEL" | "STORY";

/** Linha do calendário editorial sugerida — ainda não é um post gravado. */
export interface EditorialSlot {
  /** Data sugerida (UTC, 00:00 do dia). */
  plannedFor: Date;
  format: MarketingFormatKey;
  objective: MarketingObjectiveKey;
  /** Tema curto. */
  topic: string;
  /** Por que este tema agora (sinal de produto que o justifica). */
  rationale: string;
}

/**
 * Sinal de produto que alimenta a pauta. Sem sinal, o agente inventa tema —
 * e tema inventado vira post genérico.
 */
export type PautaSignal =
  | {
      kind: "PARTNERS_NOT_PAYING";
      count: number;
      names: string[];
    }
  | {
      kind: "CHURN_RISK";
      count: number;
    }
  | {
      kind: "RECENT_EVOLUTIONS";
      last30Days: number;
      /** Mês com maior volume nos últimos 6 meses. */
      peakMonthLabel: string | null;
    }
  | {
      kind: "NO_EVOLUTIONS_THIS_MONTH";
      monthLabel: string;
    }
  | {
      kind: "B2C_ADOPTION";
      patientCount: number;
    }
  | {
      kind: "NO_SIGNAL";
    };

export interface PautaSnapshot {
  capturedAt: Date;
  signals: PautaSignal[];
}

/** CTA canônico por objetivo — nunca inventar URL/valor. */
export const CTA_BY_OBJECTIVE: Record<MarketingObjectiveKey, string> = {
  AWARENESS: "Salva esse post para a próxima consulta.",
  CONSIDERATION: "Comenta o que você mais esquece depois da consulta.",
  CONVERSION_B2C: "Comece em aievolui.com.br/paciente",
  CONVERSION_PRO: "Conheça os planos em aievolui.com.br/profissional",
};

/** Cadência alvo: misto topo + fundo, ~4x/semana. */
export const EDITORIAL_CADENCE = {
  postsPerWeek: 4,
  /** Proporção alvo por objetivo (soma 1). */
  mix: {
    AWARENESS: 0.4,
    CONSIDERATION: 0.2,
    CONVERSION_B2C: 0.25,
    CONVERSION_PRO: 0.15,
  } satisfies Record<MarketingObjectiveKey, number>,
} as const;

/** Limites da Graph API que o rascunho já precisa respeitar. */
export const INSTAGRAM_LIMITS = {
  /** Legenda do feed. */
  captionMaxChars: 2200,
  /** Carrossel: 2 a 10 itens. */
  carouselMinItems: 2,
  carouselMaxItems: 10,
  /** Hashtags: acima de ~10 derruba alcance em 2026; time mantém 5–8. */
  hashtagsRecommended: { min: 5, max: 8 },
  /** Alt text por imagem. */
  altTextMaxChars: 1000,
} as const;
