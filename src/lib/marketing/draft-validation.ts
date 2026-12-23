/**
 * Validação determinística de rascunho de post — roda **antes** de qualquer
 * envio para aprovação. É o "anti-alucinação" do marketing: legenda com preço
 * inventado, CTA errado ou promessa clínica não passam daqui.
 *
 * Puro (sem banco, sem rede) para ser testável isoladamente.
 */

import { sanitizeText } from "@/lib/sanitize";
import {
  CTA_BY_OBJECTIVE,
  INSTAGRAM_LIMITS,
  type MarketingFormatKey,
  type MarketingObjectiveKey,
} from "@/lib/marketing/types";

export type DraftIssue = {
  code:
    | "CAPTION_EMPTY"
    | "CAPTION_TOO_LONG"
    | "MISSING_CTA"
    | "WRONG_CTA"
    | "HASHTAG_COUNT"
    | "CAROUSEL_SLIDES"
    | "MISSING_SCRIPT"
    | "FORBIDDEN_CLAIM"
    | "UNVERIFIED_PRICE";
  severity: "error" | "warning";
  message: string;
};

const FORBIDDEN_CLAIMS: ReadonlyArray<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(cura|curar|cura\s+garantida|garantimos\s+a\s+cura)\b/i,
    reason: "Promessa de cura é vedada (CFM/LGPD e política Meta).",
  },
  {
    pattern: /\b(substitui\s+(o\s+)?m[eé]dico|dispensa\s+(o\s+)?m[eé]dico)\b/i,
    reason: "Não pode sugerir substituição do profissional de saúde.",
  },
  {
    pattern: /\b(diagn[oó]stico\s+autom[aá]tico|a\s+IA\s+diagnostica)\b/i,
    reason: "A IA não diagnostica — o profissional conduz o cuidado.",
  },
  {
    pattern: /\b(\d+%|garantido|sem\s+erro|resultado\s+garantido)\b/i,
    reason: "Estatística/promessa sem fonte verificável.",
  },
];

/** Preços conhecidos (centavos → string BRL aceita no texto). */
const KNOWN_PRICE_STRINGS = new Set([
  "R$ 18,90",
  "R$ 49,90",
  "R$ 87,90",
  "R$ 159,80",
  "R$ 273,70",
]);

export type DraftInput = {
  format: MarketingFormatKey;
  objective: MarketingObjectiveKey;
  caption: string | null;
  script?: string | null;
  /** Nº de imagens do carrossel (0 para reel/story). */
  carouselItems?: number;
};

export type DraftValidation = {
  ok: boolean;
  issues: DraftIssue[];
  /** Legenda já sanitizada (pronta para gravar). */
  sanitizedCaption: string;
};

function countHashtags(caption: string): number {
  return (caption.match(/#[0-9A-Za-zÀ-ÿ_]+/g) ?? []).length;
}

function extractPrices(caption: string): string[] {
  return caption.match(/R\$\s?\d{1,3}(?:\.\d{3})*,\d{2}/g) ?? [];
}

export function validateDraft(input: DraftInput): DraftValidation {
  const issues: DraftIssue[] = [];
  const caption = sanitizeText(input.caption ?? "");
  const expectedCta = CTA_BY_OBJECTIVE[input.objective];

  if (!caption) {
    issues.push({
      code: "CAPTION_EMPTY",
      severity: "error",
      message: "Legenda vazia.",
    });
  } else if (caption.length > INSTAGRAM_LIMITS.captionMaxChars) {
    issues.push({
      code: "CAPTION_TOO_LONG",
      severity: "error",
      message: `Legenda com ${caption.length} caracteres (máx. ${INSTAGRAM_LIMITS.captionMaxChars}).`,
    });
  }

  if (caption) {
    // CTA: a URL precisa bater com o objetivo. Post de conversão B2C com CTA
    // de profissional é o erro mais caro (queima a pauta inteira).
    const hasAnyCta = caption.includes("aievolui.com.br");
    const hasExpected = caption.includes(expectedCta);

    if (input.objective === "CONVERSION_B2C" || input.objective === "CONVERSION_PRO") {
      if (!hasAnyCta) {
        issues.push({
          code: "MISSING_CTA",
          severity: "error",
          message: `Post de conversão sem link. Esperado: "${expectedCta}".`,
        });
      } else if (!hasExpected) {
        issues.push({
          code: "WRONG_CTA",
          severity: "error",
          message: `CTA não corresponde ao objetivo. Esperado: "${expectedCta}".`,
        });
      }
    }

    const hashtags = countHashtags(caption);
    const { min, max } = INSTAGRAM_LIMITS.hashtagsRecommended;
    if (hashtags < min || hashtags > max) {
      issues.push({
        code: "HASHTAG_COUNT",
        severity: "warning",
        message: `${hashtags} hashtag(s) — o time usa entre ${min} e ${max}.`,
      });
    }

    for (const price of extractPrices(caption)) {
      if (!KNOWN_PRICE_STRINGS.has(price.replace(/\s+/g, " "))) {
        issues.push({
          code: "UNVERIFIED_PRICE",
          severity: "error",
          message: `Preço "${price}" não consta na tabela de planos. Use o preço real ou remova.`,
        });
      }
    }

    for (const claim of FORBIDDEN_CLAIMS) {
      if (claim.pattern.test(caption)) {
        issues.push({
          code: "FORBIDDEN_CLAIM",
          severity: "error",
          message: claim.reason,
        });
      }
    }
  }

  if (input.format === "CAROUSEL") {
    const items = input.carouselItems ?? 0;
    if (
      items < INSTAGRAM_LIMITS.carouselMinItems ||
      items > INSTAGRAM_LIMITS.carouselMaxItems
    ) {
      issues.push({
        code: "CAROUSEL_SLIDES",
        severity: "error",
        message: `Carrossel com ${items} slide(s) — a Graph API exige ${INSTAGRAM_LIMITS.carouselMinItems} a ${INSTAGRAM_LIMITS.carouselMaxItems}.`,
      });
    }
  }

  if ((input.format === "REEL" || input.format === "STORY") && !input.script?.trim()) {
    issues.push({
      code: "MISSING_SCRIPT",
      severity: "error",
      message: "Reel/story exige roteiro (gancho, cenas, CTA falado).",
    });
  }

  return {
    ok: !issues.some((i) => i.severity === "error"),
    issues,
    sanitizedCaption: caption,
  };
}
