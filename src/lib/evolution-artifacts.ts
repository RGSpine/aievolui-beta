/**
 * Artefactos derivados da evolução: ações do profissional vs. handout do paciente.
 * Validados com Zod antes de persistir (LGPD / conteúdo clínico).
 */

import { z } from "zod";
import { sanitizeText } from "@/lib/sanitize";

export const EVOLUTION_ARTIFACTS_VERSION = 1 as const;

const prioritySchema = z.enum(["low", "medium", "high"]).optional();

/** Um item de ação para o profissional (não confundir com bullets do paciente). */
export const professionalActionItemSchema = z.object({
  label: z.string().max(500),
  type: z
    .string()
    .max(80)
    .optional()
    .describe("ex.: schedule_exam, message, referral, spreadsheet, nutrition_plan, custom"),
  rationale: z.string().max(2000).optional(),
  priority: prioritySchema,
  dueHint: z.string().max(200).optional(),
  /** Concluído pelo profissional na ficha do paciente (persistido no JSON da evolução). */
  completed: z.boolean().optional(),
});

export type ProfessionalActionItem = z.infer<typeof professionalActionItemSchema>;

export const professionalActionsStoredSchema = z.object({
  v: z.literal(EVOLUTION_ARTIFACTS_VERSION),
  items: z.array(professionalActionItemSchema).max(20),
});

export type ProfessionalActionsStored = z.infer<typeof professionalActionsStoredSchema>;

export const patientHandoutStoredSchema = z.object({
  v: z.literal(EVOLUTION_ARTIFACTS_VERSION),
  summary: z.string().max(4000).optional(),
  bullets: z.array(z.string().max(2000)).max(30),
});

export type PatientHandoutStored = z.infer<typeof patientHandoutStoredSchema>;

/** Campos opcionais devolvidos pela LLM no mesmo JSON da evolução. */
export const llmEvolutionArtifactsSchema = z.object({
  hasProfessionalActions: z.boolean().optional(),
  hasPatientEducation: z.boolean().optional(),
  professionalActions: z.array(professionalActionItemSchema).optional(),
  patientHandoutBullets: z.array(z.string()).optional(),
  patientHandoutSummary: z.string().optional(),
});

export type LlmEvolutionArtifacts = z.infer<typeof llmEvolutionArtifactsSchema>;

function sanitizeActionItem(item: ProfessionalActionItem): ProfessionalActionItem {
  return {
    label: sanitizeText(item.label).slice(0, 500),
    type: item.type ? sanitizeText(item.type).slice(0, 80) : undefined,
    rationale: item.rationale ? sanitizeText(item.rationale).slice(0, 2000) : undefined,
    priority: item.priority,
    dueHint: item.dueHint ? sanitizeText(item.dueHint).slice(0, 200) : undefined,
    completed: typeof item.completed === "boolean" ? item.completed : undefined,
  };
}

/**
 * Converte saída bruta da IA em objetos persistíveis e sanitizados.
 * Retorna undefined para cada campo se não houver dados válidos.
 */
export function parseAndSanitizeEvolutionArtifacts(
  raw: unknown
): {
  professionalActions: ProfessionalActionsStored | undefined;
  patientHandout: PatientHandoutStored | undefined;
} {
  const parsed = llmEvolutionArtifactsSchema.safeParse(raw);
  if (!parsed.success) {
    return { professionalActions: undefined, patientHandout: undefined };
  }

  const d = parsed.data;
  let professionalActions: ProfessionalActionsStored | undefined;
  let patientHandout: PatientHandoutStored | undefined;

  const hasProf =
    d.hasProfessionalActions === true ||
    (Array.isArray(d.professionalActions) && d.professionalActions.length > 0);
  if (hasProf && d.professionalActions && d.professionalActions.length > 0) {
    const items = d.professionalActions.map(sanitizeActionItem).filter((i) => i.label.length > 0);
    if (items.length > 0) {
      const checked = professionalActionsStoredSchema.safeParse({
        v: EVOLUTION_ARTIFACTS_VERSION,
        items,
      });
      if (checked.success) professionalActions = checked.data;
    }
  }

  const hasPatient =
    d.hasPatientEducation === true ||
    (Array.isArray(d.patientHandoutBullets) && d.patientHandoutBullets.length > 0) ||
    (typeof d.patientHandoutSummary === "string" && d.patientHandoutSummary.trim().length > 0);

  if (hasPatient) {
    const bullets = (d.patientHandoutBullets ?? [])
      .map((b) => sanitizeText(b))
      .filter((b) => b.length > 0)
      .slice(0, 30);
    const summary = d.patientHandoutSummary ? sanitizeText(d.patientHandoutSummary).slice(0, 4000) : undefined;
    if (bullets.length > 0 || (summary && summary.length > 0)) {
      const checked = patientHandoutStoredSchema.safeParse({
        v: EVOLUTION_ARTIFACTS_VERSION,
        bullets,
        summary: summary && summary.length > 0 ? summary : undefined,
      });
      if (checked.success) patientHandout = checked.data;
    }
  }

  return { professionalActions, patientHandout };
}

/** Garante shape mínimo para UI de revisão (evita crash se a IA devolver JSON parcial). */
export function coerceProfessionalActionsForReview(raw: unknown): ProfessionalActionsStored {
  const parsed = professionalActionsStoredSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  if (raw && typeof raw === "object" && Array.isArray((raw as ProfessionalActionsStored).items)) {
    const checked = professionalActionsStoredSchema.safeParse({
      v: EVOLUTION_ARTIFACTS_VERSION,
      items: (raw as ProfessionalActionsStored).items,
    });
    if (checked.success) return checked.data;
  }
  return { v: EVOLUTION_ARTIFACTS_VERSION, items: [] };
}

export function coercePatientHandoutForReview(raw: unknown): PatientHandoutStored {
  const parsed = patientHandoutStoredSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return { v: EVOLUTION_ARTIFACTS_VERSION, bullets: [] };
}

/** Conta itens de ação ainda pendentes (completed !== true) para badge na lista de pacientes. */
export function countProfessionalActionItems(stored: unknown): number {
  const parsed = professionalActionsStoredSchema.safeParse(stored);
  if (!parsed.success) return 0;
  return parsed.data.items.filter((i) => i.completed !== true).length;
}
