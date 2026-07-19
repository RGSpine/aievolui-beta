import { sanitizeText } from "@/lib/sanitize";
import {
  coerceMedicationsAndSupplementsForReview,
  coercePatientHandoutForReview,
  coerceProfessionalActionsForReview,
  type MedicationsAndSupplementsStored,
  type PatientHandoutStored,
  type ProfessionalActionsStored,
} from "@/lib/evolution-artifacts";

/**
 * Rascunho da última evolução para «Continuar da última» / Usar como base.
 * Inclui texto clínico + artefactos (Pontos de Ação / Orientações / Medicamentos)
 * e clinicalMeta. Artefactos JSON vão para a página de edição e ficha do paciente;
 * Medicamentos & Suplementos também entram no PDF (secção destacada, como Exames).
 */
export type EvolutionCopyDraft = {
  evolutionId: string;
  dateLabel: string;
  preview: string;
  content: string;
  professionalActions: ProfessionalActionsStored;
  patientHandout: PatientHandoutStored;
  medicationsAndSupplements: MedicationsAndSupplementsStored;
  clinicalMeta?: Record<string, string | undefined>;
};

const PREVIEW_MAX = 220;

export function buildEvolutionCopyPreview(content: string): string {
  const clean = sanitizeText(content).replace(/\s+/g, " ").trim();
  if (clean.length <= PREVIEW_MAX) return clean;
  return `${clean.slice(0, PREVIEW_MAX - 1)}…`;
}

export function formatEvolutionCopyDateLabel(date: Date): string {
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Normaliza clinicalMeta persistido (Json) para o shape usado na revisão/salvamento. */
export function clinicalMetaFromEvolutionJson(
  raw: unknown,
): Record<string, string | undefined> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, string | undefined> = {};
  let hasAny = false;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== "string") continue;
    const cleaned = sanitizeText(value).trim();
    if (!cleaned) continue;
    out[key] = cleaned.slice(0, 2000);
    hasAny = true;
  }
  return hasAny ? out : undefined;
}

export function evolutionRowToCopyDraft(row: {
  id: string;
  date: Date;
  content: string | null;
  professionalActions?: unknown;
  patientHandout?: unknown;
  medicationsAndSupplements?: unknown;
  clinicalMeta?: unknown;
}): EvolutionCopyDraft | null {
  const content = sanitizeText(row.content ?? "").trim();
  const professionalActions = coerceProfessionalActionsForReview(row.professionalActions);
  const patientHandout = coercePatientHandoutForReview(row.patientHandout);
  const medicationsAndSupplements = coerceMedicationsAndSupplementsForReview(
    row.medicationsAndSupplements,
  );
  const clinicalMeta = clinicalMetaFromEvolutionJson(row.clinicalMeta);

  const hasArtifacts =
    professionalActions.items.length > 0 ||
    patientHandout.bullets.length > 0 ||
    Boolean(patientHandout.summary?.trim()) ||
    medicationsAndSupplements.items.length > 0 ||
    Boolean(medicationsAndSupplements.summary?.trim()) ||
    Boolean(clinicalMeta);

  if (!content && !hasArtifacts) return null;

  return {
    evolutionId: row.id,
    dateLabel: formatEvolutionCopyDateLabel(row.date),
    preview: content
      ? buildEvolutionCopyPreview(content)
      : "Última evolução com orientações / pontos de ação / medicamentos.",
    content,
    professionalActions,
    patientHandout,
    medicationsAndSupplements,
    clinicalMeta,
  };
}

/**
 * Garante shape mínimo do draft para UI (evita crash se artefactos vierem
 * opcionais / ausentes — ex.: contrato mobile ou payload parcial).
 */
export function ensureEvolutionCopyDraftArtifacts(
  draft: Partial<
    Pick<
      EvolutionCopyDraft,
      "professionalActions" | "patientHandout" | "medicationsAndSupplements"
    >
  >,
): Pick<
  EvolutionCopyDraft,
  "professionalActions" | "patientHandout" | "medicationsAndSupplements"
> {
  return {
    professionalActions: coerceProfessionalActionsForReview(draft.professionalActions),
    patientHandout: coercePatientHandoutForReview(draft.patientHandout),
    medicationsAndSupplements: coerceMedicationsAndSupplementsForReview(
      draft.medicationsAndSupplements,
    ),
  };
}
