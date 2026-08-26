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

const medicationKindSchema = z.enum(["medication", "supplement", "other"]).optional();

/**
 * Medicamento ou suplemento mencionado na evolução (áudio, anexos ou texto).
 * Distinto de patientHandout (linguagem leiga) e professionalActions (tarefas).
 */
export const medicationSupplementItemSchema = z.object({
  name: z.string().max(300),
  kind: medicationKindSchema.describe("medication | supplement | other"),
  dose: z.string().max(200).optional(),
  frequency: z.string().max(200).optional(),
  route: z.string().max(120).optional(),
  effects: z.string().max(2000).optional(),
  interactions: z.string().max(2000).optional(),
  notes: z.string().max(2000).optional(),
});

export type MedicationSupplementItem = z.infer<typeof medicationSupplementItemSchema>;

export const medicationsAndSupplementsStoredSchema = z.object({
  v: z.literal(EVOLUTION_ARTIFACTS_VERSION),
  summary: z.string().max(4000).optional(),
  items: z.array(medicationSupplementItemSchema).max(30),
});

export type MedicationsAndSupplementsStored = z.infer<
  typeof medicationsAndSupplementsStoredSchema
>;

/** Plano/pacote comercial mencionado (venda ou sessão de plano) — não é action item clínico. */
export const commercialCarePlanLlmSchema = z
  .object({
    contracted: z.boolean().optional(),
    purchaseType: z.enum(["SINGLE", "PACKAGE"]).optional(),
    sessionCount: z.coerce.number().int().min(1).max(200).optional(),
    serviceNameHint: z.string().max(200).optional(),
    thisVisitIsPlanSession: z.boolean().optional(),
    evidence: z.string().max(500).optional(),
  })
  .optional();

/** Campos opcionais devolvidos pela LLM no mesmo JSON da evolução. */
export const llmEvolutionArtifactsSchema = z.object({
  hasProfessionalActions: z.boolean().optional(),
  hasPatientEducation: z.boolean().optional(),
  hasMedicationsAndSupplements: z.boolean().optional(),
  professionalActions: z.array(professionalActionItemSchema).optional(),
  patientHandoutBullets: z.array(z.string()).optional(),
  patientHandoutSummary: z.string().optional(),
  medicationsAndSupplements: z.array(medicationSupplementItemSchema).optional(),
  medicationsAndSupplementsSummary: z.string().optional(),
  commercialCarePlan: commercialCarePlanLlmSchema,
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

function sanitizeMedicationItem(item: MedicationSupplementItem): MedicationSupplementItem {
  const kind =
    item.kind === "medication" || item.kind === "supplement" || item.kind === "other"
      ? item.kind
      : undefined;
  return {
    name: sanitizeText(item.name).slice(0, 300),
    kind,
    dose: item.dose ? sanitizeText(item.dose).slice(0, 200) : undefined,
    frequency: item.frequency ? sanitizeText(item.frequency).slice(0, 200) : undefined,
    route: item.route ? sanitizeText(item.route).slice(0, 120) : undefined,
    effects: item.effects ? sanitizeText(item.effects).slice(0, 2000) : undefined,
    interactions: item.interactions
      ? sanitizeText(item.interactions).slice(0, 2000)
      : undefined,
    notes: item.notes ? sanitizeText(item.notes).slice(0, 2000) : undefined,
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
  medicationsAndSupplements: MedicationsAndSupplementsStored | undefined;
  commercialCarePlan: z.infer<typeof commercialCarePlanLlmSchema>;
} {
  const parsed = llmEvolutionArtifactsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      professionalActions: undefined,
      patientHandout: undefined,
      medicationsAndSupplements: undefined,
      commercialCarePlan: undefined,
    };
  }

  const d = parsed.data;
  let professionalActions: ProfessionalActionsStored | undefined;
  let patientHandout: PatientHandoutStored | undefined;
  let medicationsAndSupplements: MedicationsAndSupplementsStored | undefined;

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

  const hasMeds =
    d.hasMedicationsAndSupplements === true ||
    (Array.isArray(d.medicationsAndSupplements) && d.medicationsAndSupplements.length > 0) ||
    (typeof d.medicationsAndSupplementsSummary === "string" &&
      d.medicationsAndSupplementsSummary.trim().length > 0);

  if (hasMeds) {
    const items = (d.medicationsAndSupplements ?? [])
      .map(sanitizeMedicationItem)
      .filter((i) => i.name.length > 0)
      .slice(0, 30);
    const summary = d.medicationsAndSupplementsSummary
      ? sanitizeText(d.medicationsAndSupplementsSummary).slice(0, 4000)
      : undefined;
    if (items.length > 0 || (summary && summary.length > 0)) {
      const checked = medicationsAndSupplementsStoredSchema.safeParse({
        v: EVOLUTION_ARTIFACTS_VERSION,
        items,
        summary: summary && summary.length > 0 ? summary : undefined,
      });
      if (checked.success) medicationsAndSupplements = checked.data;
    }
  }

  const commercialCarePlan = d.commercialCarePlan
    ? {
        contracted: d.commercialCarePlan.contracted,
        purchaseType: d.commercialCarePlan.purchaseType,
        sessionCount: d.commercialCarePlan.sessionCount,
        serviceNameHint: d.commercialCarePlan.serviceNameHint
          ? sanitizeText(d.commercialCarePlan.serviceNameHint).slice(0, 200)
          : undefined,
        thisVisitIsPlanSession: d.commercialCarePlan.thisVisitIsPlanSession,
        evidence: d.commercialCarePlan.evidence
          ? sanitizeText(d.commercialCarePlan.evidence).slice(0, 500)
          : undefined,
      }
    : undefined;

  return {
    professionalActions,
    patientHandout,
    medicationsAndSupplements,
    commercialCarePlan,
  };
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

/**
 * Normaliza handout persistido/legado para a UI.
 * Importante para «Continuar da última»: se Zod falhar no shape estrito (ex.: `v` ausente
 * ou bullet vazio/null), **não** descartar o conteúdo — sanitizar e remontar.
 */
export function coercePatientHandoutForReview(raw: unknown): PatientHandoutStored {
  const parsed = patientHandoutStoredSchema.safeParse(raw);
  if (parsed.success) return parsed.data;

  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const bulletsRaw = Array.isArray(obj.bullets) ? obj.bullets : [];
    const bullets = bulletsRaw
      .filter((b): b is string => typeof b === "string")
      .map((b) => sanitizeText(b).trim())
      .filter((b) => b.length > 0)
      .slice(0, 30)
      .map((b) => b.slice(0, 2000));
    const summaryRaw =
      typeof obj.summary === "string" ? sanitizeText(obj.summary).trim().slice(0, 4000) : "";
    const checked = patientHandoutStoredSchema.safeParse({
      v: EVOLUTION_ARTIFACTS_VERSION,
      bullets,
      ...(summaryRaw ? { summary: summaryRaw } : {}),
    });
    if (checked.success) return checked.data;
  }

  return { v: EVOLUTION_ARTIFACTS_VERSION, bullets: [] };
}

export function coerceMedicationsAndSupplementsForReview(
  raw: unknown,
): MedicationsAndSupplementsStored {
  const parsed = medicationsAndSupplementsStoredSchema.safeParse(raw);
  if (parsed.success) return parsed.data;

  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const itemsRaw = Array.isArray(obj.items) ? obj.items : [];
    const items: MedicationSupplementItem[] = [];

    for (const entry of itemsRaw) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
      const rec = entry as Record<string, unknown>;
      const name =
        typeof rec.name === "string" ? sanitizeText(rec.name).trim().slice(0, 300) : "";
      if (!name) continue;

      const kindRaw = typeof rec.kind === "string" ? rec.kind.trim() : undefined;
      const kind =
        kindRaw === "medication" || kindRaw === "supplement" || kindRaw === "other"
          ? kindRaw
          : undefined;

      const optStr = (value: unknown, max: number): string | undefined => {
        if (typeof value !== "string") return undefined;
        const cleaned = sanitizeText(value).trim().slice(0, max);
        return cleaned || undefined;
      };

      items.push(
        sanitizeMedicationItem({
          name,
          kind,
          dose: optStr(rec.dose, 200),
          frequency: optStr(rec.frequency, 200),
          route: optStr(rec.route, 120),
          effects: optStr(rec.effects, 2000),
          interactions: optStr(rec.interactions, 2000),
          notes: optStr(rec.notes, 2000),
        }),
      );
      if (items.length >= 30) break;
    }

    const summaryRaw =
      typeof obj.summary === "string"
        ? sanitizeText(obj.summary).trim().slice(0, 4000)
        : "";
    const checked = medicationsAndSupplementsStoredSchema.safeParse({
      v: EVOLUTION_ARTIFACTS_VERSION,
      items,
      ...(summaryRaw ? { summary: summaryRaw } : {}),
    });
    if (checked.success) return checked.data;
  }

  return { v: EVOLUTION_ARTIFACTS_VERSION, items: [] };
}

/** Texto plano para PDF / append em Evolution.content (estilo EXAMES COMPLEMENTARES). */
export function formatMedicationsAndSupplementsForDocument(
  stored: MedicationsAndSupplementsStored | null | undefined,
): string {
  if (!stored) return "";
  const lines: string[] = [];
  if (stored.summary?.trim()) {
    lines.push(stored.summary.trim());
  }
  for (const item of stored.items ?? []) {
    const name = item.name?.trim();
    if (!name) continue;
    const kindLabel =
      item.kind === "supplement"
        ? "Suplemento"
        : item.kind === "other"
          ? "Outro"
          : item.kind === "medication"
            ? "Medicamento"
            : null;
    const head = kindLabel ? `${name} (${kindLabel})` : name;
    const parts: string[] = [head];
    if (item.dose?.trim()) parts.push(`Dose: ${item.dose.trim()}`);
    if (item.frequency?.trim()) parts.push(`Frequência: ${item.frequency.trim()}`);
    if (item.route?.trim()) parts.push(`Via: ${item.route.trim()}`);
    if (item.effects?.trim()) parts.push(`Efeitos: ${item.effects.trim()}`);
    if (item.interactions?.trim()) parts.push(`Interações: ${item.interactions.trim()}`);
    if (item.notes?.trim()) parts.push(`Obs.: ${item.notes.trim()}`);
    lines.push(parts.join(" — "));
  }
  return lines.join("\n").trim();
}

/** Conta itens de ação ainda pendentes (completed !== true) para badge na lista de pacientes. */
export function countProfessionalActionItems(stored: unknown): number {
  const parsed = professionalActionsStoredSchema.safeParse(stored);
  if (!parsed.success) return 0;
  return parsed.data.items.filter((i) => i.completed !== true).length;
}

/** Rótulos amigáveis para `type` dos pontos de ação (nunca exibir snake_case cru). */
export const PROFESSIONAL_ACTION_TYPE_LABELS: Record<string, string> = {
  schedule_exam: "Agendar exame",
  message: "Mensagem / contato",
  spreadsheet: "Planilha / registro",
  referral: "Encaminhamento",
  nutrition_plan: "Plano alimentar",
  custom: "Outro",
};

export function formatProfessionalActionTypeLabel(
  type: string | undefined | null,
): string | null {
  if (!type?.trim()) return null;
  const key = type.trim().toLowerCase();
  return PROFESSIONAL_ACTION_TYPE_LABELS[key] ?? null;
}

export type ProfessionalActionPriority = "low" | "medium" | "high";

export function normalizeProfessionalActionPriority(
  priority: string | undefined | null,
): ProfessionalActionPriority | null {
  if (!priority) return null;
  const key = priority.trim().toLowerCase();
  if (key === "low" || key === "medium" || key === "high") return key;
  return null;
}

/** Prioridade na UI: low = sem pressa (verde), medium = rápida (amarelo), high = urgente (vermelho). */
export function professionalActionPriorityDisplay(
  priority: string | undefined | null,
): { key: ProfessionalActionPriority; label: string; className: string } | null {
  const key = normalizeProfessionalActionPriority(priority);
  if (!key) return null;
  if (key === "low") {
    return {
      key,
      label: "sem pressa",
      className:
        "border-success/40 bg-success/15 text-success dark:border-success/50 dark:bg-success/20 dark:text-success",
    };
  }
  if (key === "medium") {
    return {
      key,
      label: "rápida",
      className:
        "border-warning/40 bg-warning/15 text-warning dark:border-warning/50 dark:bg-warning/20 dark:text-warning",
    };
  }
  return {
    key,
    label: "urgente",
    className:
      "border-destructive/40 bg-destructive/15 text-destructive dark:border-destructive/50 dark:bg-destructive/20 dark:text-destructive",
  };
}

export function professionalActionsHasContent(
  stored: ProfessionalActionsStored | undefined,
): boolean {
  return Boolean(stored?.items.some((i) => i.label.trim().length > 0));
}

export function patientHandoutHasContent(stored: PatientHandoutStored | undefined): boolean {
  if (!stored) return false;
  return stored.bullets.length > 0 || Boolean(stored.summary?.trim());
}

export function medicationsAndSupplementsHasContent(
  stored: MedicationsAndSupplementsStored | undefined,
): boolean {
  if (!stored) return false;
  return (
    stored.items.some((i) => i.name.trim().length > 0) ||
    Boolean(stored.summary?.trim())
  );
}

export function clinicalMetaHasContent(
  meta: Record<string, string | undefined> | undefined,
): boolean {
  if (!meta) return false;
  return Object.values(meta).some((v) => typeof v === "string" && v.trim().length > 0);
}

export type EvolutionArtifactsBundle = {
  clinicalMeta?: Record<string, string | undefined>;
  professionalActions: ProfessionalActionsStored;
  patientHandout: PatientHandoutStored;
  medicationsAndSupplements: MedicationsAndSupplementsStored;
};

/**
 * Mescla artefactos da IA com rascunho anterior (ex.: «Continuar da última»).
 * A IA só substitui um campo quando trouxer conteúdo significativo; senão mantém o anterior.
 */
export function mergeEvolutionArtifactsPreferringApi(
  fromApi: EvolutionArtifactsBundle,
  previous?: Partial<EvolutionArtifactsBundle>,
): EvolutionArtifactsBundle {
  return {
    clinicalMeta: clinicalMetaHasContent(fromApi.clinicalMeta)
      ? fromApi.clinicalMeta
      : clinicalMetaHasContent(previous?.clinicalMeta)
        ? previous!.clinicalMeta
        : undefined,
    professionalActions: professionalActionsHasContent(fromApi.professionalActions)
      ? fromApi.professionalActions
      : professionalActionsHasContent(previous?.professionalActions)
        ? previous!.professionalActions!
        : fromApi.professionalActions,
    patientHandout: patientHandoutHasContent(fromApi.patientHandout)
      ? fromApi.patientHandout
      : patientHandoutHasContent(previous?.patientHandout)
        ? previous!.patientHandout!
        : fromApi.patientHandout,
    medicationsAndSupplements: medicationsAndSupplementsHasContent(
      fromApi.medicationsAndSupplements,
    )
      ? fromApi.medicationsAndSupplements
      : medicationsAndSupplementsHasContent(previous?.medicationsAndSupplements)
        ? previous!.medicationsAndSupplements!
        : fromApi.medicationsAndSupplements,
  };
}
