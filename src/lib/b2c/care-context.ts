import { z } from "zod";

/**
 * Contexto de ciclo de vida do perfil — genérico o bastante para gestação/0–6
 * agora e outros públicos depois (adulto, crônico, etc.).
 */
export const careLifeStageSchema = z.enum([
  "pregnancy",
  "postpartum",
  "infant",
  "child",
  "adult",
  "other",
]);
export type CareLifeStage = z.infer<typeof careLifeStageSchema>;

const isoDateOptional = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .nullable();

export const careContextSchema = z
  .object({
    lifeStage: careLifeStageSchema.optional().nullable(),
    /** Data da última menstruação (gestação). */
    dum: isoDateOptional,
    /** Data provável do parto. */
    dpp: isoDateOptional,
    /** Semanas gestacionais informadas (se não der para derivar da DUM). */
    gestationalWeeks: z.number().int().min(0).max(45).optional().nullable(),
    /** Data do parto (puerpério). */
    deliveryDate: isoDateOptional,
  })
  .strict();

export type CareContext = z.infer<typeof careContextSchema>;

export const CARE_LIFE_STAGE_LABELS: Record<CareLifeStage, string> = {
  pregnancy: "Gestação",
  postpartum: "Puerpério",
  infant: "Lactente (0–24 meses)",
  child: "Criança",
  adult: "Adulto",
  other: "Outro",
};

export function parseCareContext(raw: unknown): CareContext | null {
  if (raw == null) return null;
  const parsed = careContextSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Contexto limpo para persistir em coluna JSON.
 *
 * Devolve `null` (não `Prisma.DbNull`) de propósito: este módulo também é
 * importado por client components, e importar `@prisma/client` aqui puxaria o
 * runtime inteiro do Prisma para o bundle do navegador. O caller
 * (`b2c-health.ts`, server-only) converte `null` em `Prisma.DbNull`.
 */
export function careContextToJson(value: CareContext | null | undefined): CareContext | null {
  if (!value || Object.keys(value).length === 0) return null;
  const cleaned: CareContext = {};
  if (value.lifeStage) cleaned.lifeStage = value.lifeStage;
  if (value.dum) cleaned.dum = value.dum;
  if (value.dpp) cleaned.dpp = value.dpp;
  if (value.gestationalWeeks != null) {
    cleaned.gestationalWeeks = value.gestationalWeeks;
  }
  if (value.deliveryDate) cleaned.deliveryDate = value.deliveryDate;
  return Object.keys(cleaned).length === 0 ? null : cleaned;
}

/** Idade em meses completos a partir da DOB (UTC date). */
export function ageInMonths(
  dateOfBirth: Date | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!dateOfBirth || Number.isNaN(dateOfBirth.getTime())) return null;
  const years = now.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const months = now.getUTCMonth() - dateOfBirth.getUTCMonth();
  let total = years * 12 + months;
  if (now.getUTCDate() < dateOfBirth.getUTCDate()) total -= 1;
  return Math.max(0, total);
}

export function formatAgeLabel(
  dateOfBirth: Date | null | undefined,
  now: Date = new Date(),
): string {
  const months = ageInMonths(dateOfBirth, now);
  if (months == null) return "idade não informada";
  if (months < 24) {
    return months === 1 ? "1 mês" : `${months} meses`;
  }
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (rem === 0) return years === 1 ? "1 ano" : `${years} anos`;
  return `${years} anos e ${rem} ${rem === 1 ? "mês" : "meses"}`;
}

/** Sugere lifeStage a partir de relationship + DOB + careContext parcial. */
export function suggestLifeStage(params: {
  relationship?: string | null;
  dateOfBirth?: Date | null;
  careContext?: CareContext | null;
  now?: Date;
}): CareLifeStage | null {
  const existing = params.careContext?.lifeStage;
  if (existing) return existing;
  if (params.careContext?.dum || params.careContext?.gestationalWeeks != null) {
    return "pregnancy";
  }
  if (params.careContext?.deliveryDate) return "postpartum";

  const months = ageInMonths(params.dateOfBirth, params.now);
  if (params.relationship === "child" && months != null) {
    if (months < 24) return "infant";
    if (months < 12 * 7) return "child";
  }
  if (params.relationship === "self" || !params.relationship) {
    if (months != null && months >= 12 * 18) return "adult";
  }
  return null;
}

export function weeksFromDum(
  dumIso: string,
  now: Date = new Date(),
): number | null {
  const dum = new Date(`${dumIso}T12:00:00.000Z`);
  if (Number.isNaN(dum.getTime())) return null;
  const diffMs = now.getTime() - dum.getTime();
  if (diffMs < 0) return null;
  return Math.min(45, Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000)));
}

/** Bloco de texto para prompts de chat/intake (sem inventar clínica). */
export function formatCareContextBlock(params: {
  careContext?: CareContext | null;
  dateOfBirth?: Date | null;
  relationship?: string | null;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const ctx = params.careContext ?? null;
  const stage =
    suggestLifeStage({
      relationship: params.relationship,
      dateOfBirth: params.dateOfBirth,
      careContext: ctx,
      now,
    }) ?? null;
  const age = formatAgeLabel(params.dateOfBirth, now);
  const lines: string[] = [
    `Idade: ${age}`,
    `Parentesco do perfil: ${params.relationship ?? "self"}`,
  ];
  if (stage) {
    lines.push(`Ciclo de vida: ${CARE_LIFE_STAGE_LABELS[stage]} (${stage})`);
  }
  if (ctx?.gestationalWeeks != null) {
    lines.push(`Semanas gestacionais informadas: ${ctx.gestationalWeeks}`);
  } else if (ctx?.dum) {
    const w = weeksFromDum(ctx.dum, now);
    if (w != null) lines.push(`Semanas gestacionais (aprox. pela DUM): ${w}`);
    lines.push(`DUM: ${ctx.dum}`);
  }
  if (ctx?.dpp) lines.push(`DPP: ${ctx.dpp}`);
  if (ctx?.deliveryDate) lines.push(`Data do parto: ${ctx.deliveryDate}`);
  return lines.join("\n");
}

export const optionalCareContextInputSchema = careContextSchema
  .partial()
  .optional()
  .nullable();
