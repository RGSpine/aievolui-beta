/**
 * Tópicos principais do caso clínico (nível paciente), persistidos em Patient.clinicalCaseHighlights.
 */

import { z } from "zod";
import { sanitizeText } from "@/lib/sanitize";

export const CLINICAL_CASE_HIGHLIGHTS_VERSION = 1 as const;

const BULLET_MAX_LEN = 220;
const BULLETS_MAX_COUNT = 15;

export const clinicalCaseHighlightsStoredSchema = z.object({
  v: z.literal(CLINICAL_CASE_HIGHLIGHTS_VERSION),
  bullets: z.array(z.string().max(BULLET_MAX_LEN)).min(1).max(BULLETS_MAX_COUNT),
});

export type ClinicalCaseHighlightsStored = z.infer<typeof clinicalCaseHighlightsStoredSchema>;

export function sanitizeClinicalCaseHighlights(
  stored: ClinicalCaseHighlightsStored
): ClinicalCaseHighlightsStored {
  const bullets = stored.bullets
    .map((b) => sanitizeText(b).slice(0, BULLET_MAX_LEN))
    .filter((b) => b.length > 0)
    .slice(0, BULLETS_MAX_COUNT);
  return {
    v: CLINICAL_CASE_HIGHLIGHTS_VERSION,
    bullets,
  };
}

/** Parse do Json do Prisma; retorna undefined se inválido ou vazio. */
export function parseClinicalCaseHighlightsStored(
  raw: unknown
): ClinicalCaseHighlightsStored | undefined {
  const parsed = clinicalCaseHighlightsStoredSchema.safeParse(raw);
  if (!parsed.success || parsed.data.bullets.length === 0) {
    return undefined;
  }
  return sanitizeClinicalCaseHighlights(parsed.data);
}

/**
 * Normaliza bullets vindos da IA e produz objeto persistível.
 * Retorna undefined se não houver bullets válidas após sanitização.
 */
export function buildClinicalCaseHighlightsFromBullets(
  bullets: string[]
): ClinicalCaseHighlightsStored | undefined {
  const stored = sanitizeClinicalCaseHighlights({
    v: CLINICAL_CASE_HIGHLIGHTS_VERSION,
    bullets,
  });
  if (stored.bullets.length === 0) {
    return undefined;
  }
  const revalidated = clinicalCaseHighlightsStoredSchema.safeParse(stored);
  if (!revalidated.success) {
    return undefined;
  }
  return revalidated.data;
}
