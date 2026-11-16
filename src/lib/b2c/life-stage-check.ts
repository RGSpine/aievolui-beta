import { z } from "zod";
import type { CareLifeStage } from "@/lib/b2c/care-context";

/**
 * Check-in estendido por ciclo de vida.
 * Genérico: cada estágio declara os próprios campos; o banco guarda um Json.
 */

const optionalInt = (max: number) =>
  z.number().int().min(0).max(max).nullable().optional();

/** Gestação / puerpério. */
export const pregnancyCheckSchema = z
  .object({
    /** 0 = não senti; 1 = menos; 2 = normal; 3 = mais. */
    fetalMovement: z.number().int().min(0).max(3).nullable().optional(),
    /** Pressão arterial medida em casa (mmHg), opcional. */
    systolic: optionalInt(260),
    diastolic: optionalInt(180),
    /** Inchaço nas pernas/pés (0 nenhum … 3 intenso). */
    swelling: z.number().int().min(0).max(3).nullable().optional(),
    /** 1 péssimo … 5 ótimo. */
    mood: z.number().int().min(1).max(5).nullable().optional(),
    /** Cólicas/contrações percebidas no dia. */
    contractions: z.boolean().nullable().optional(),
    notes: z.string().trim().max(600).optional(),
  })
  .strict();

/** Puerpério (inclui amamentação). */
export const postpartumCheckSchema = z
  .object({
    breastfeedingCount: optionalInt(30),
    breastfeedingDifficulty: z.number().int().min(0).max(3).nullable().optional(),
    lochia: z
      .enum(["light", "moderate", "heavy", "absent"])
      .nullable()
      .optional(),
    mood: z.number().int().min(1).max(5).nullable().optional(),
    sleepHours: optionalInt(24),
    notes: z.string().trim().max(600).optional(),
  })
  .strict();

/** Lactente / criança pequena. */
export const infantCheckSchema = z
  .object({
    /** Quantas mamadas / refeições no dia. */
    feedings: optionalInt(30),
    /** Fraldas molhadas (urina). */
    wetDiapers: optionalInt(30),
    /** Evacuações no dia. */
    stools: optionalInt(30),
    /** Horas de sono do bebê. */
    sleepHours: optionalInt(24),
    /** 0 calmo … 3 muito irritado. */
    fussiness: z.number().int().min(0).max(3).nullable().optional(),
    temperatureC: z.number().min(30).max(45).nullable().optional(),
    notes: z.string().trim().max(600).optional(),
  })
  .strict();

export type PregnancyCheck = z.infer<typeof pregnancyCheckSchema>;
export type PostpartumCheck = z.infer<typeof postpartumCheckSchema>;
export type InfantCheck = z.infer<typeof infantCheckSchema>;

/**
 * Envelope persistido em `DailyHealthCheck.lifeStageCheck`.
 * Mantém o estágio junto aos dados para permitir evolução sem migration.
 */
export const lifeStageCheckSchema = z
  .object({
    stage: z.enum([
      "pregnancy",
      "postpartum",
      "infant",
      "child",
      "adult",
      "other",
    ]),
    data: z.record(z.string(), z.unknown()),
  })
  .strict();

export type LifeStageCheck = z.infer<typeof lifeStageCheckSchema>;

export type LifeStageCheckField =
  | { kind: "counter"; key: string; label: string; unit?: string; max: number }
  | {
      kind: "scale";
      key: string;
      label: string;
      min: number;
      max: number;
      labels?: Record<number, string>;
    };

export type LifeStageCheckTemplate = {
  stage: CareLifeStage;
  label: string;
  hint: string;
  fields: LifeStageCheckField[];
};

const MOOD_SCALE = {
  1: "Péssimo",
  2: "Ruim",
  3: "Regular",
  4: "Bom",
  5: "Ótimo",
} as const;

const templatePregnancy: LifeStageCheckTemplate = {
  stage: "pregnancy",
  label: "Check-in da gestação",
  hint: "Movimentos do bebê, pressão, inchaço e como você está se sentindo.",
  fields: [
    {
      kind: "scale",
      key: "fetalMovement",
      label: "Movimentos do bebê hoje",
      min: 0,
      max: 3,
      labels: { 0: "Não senti", 1: "Menos", 2: "Normal", 3: "Mais" },
    },
    { kind: "counter", key: "systolic", label: "Pressão sistólica", unit: "mmHg", max: 260 },
    { kind: "counter", key: "diastolic", label: "Pressão diastólica", unit: "mmHg", max: 180 },
    {
      kind: "scale",
      key: "swelling",
      label: "Inchaço",
      min: 0,
      max: 3,
      labels: { 0: "Nenhum", 1: "Leve", 2: "Moderado", 3: "Intenso" },
    },
    { kind: "scale", key: "mood", label: "Humor", min: 1, max: 5, labels: MOOD_SCALE },
  ],
};

const templatePostpartum: LifeStageCheckTemplate = {
  stage: "postpartum",
  label: "Check-in do pós-parto",
  hint: "Amamentação, sangramento, sono e humor.",
  fields: [
    { kind: "counter", key: "breastfeedingCount", label: "Mamadas", unit: "vezes", max: 30 },
    {
      kind: "scale",
      key: "breastfeedingDifficulty",
      label: "Dificuldade para amamentar",
      min: 0,
      max: 3,
      labels: { 0: "Nenhuma", 1: "Leve", 2: "Moderada", 3: "Intensa" },
    },
    { kind: "counter", key: "sleepHours", label: "Horas de sono", unit: "h", max: 24 },
    { kind: "scale", key: "mood", label: "Humor", min: 1, max: 5, labels: MOOD_SCALE },
  ],
};

const templateInfant: LifeStageCheckTemplate = {
  stage: "infant",
  label: "Check-in do bebê",
  hint: "Mamadas, fraldas, sono e irritação.",
  fields: [
    { kind: "counter", key: "feedings", label: "Mamadas / refeições", max: 30 },
    { kind: "counter", key: "wetDiapers", label: "Fraldas molhadas", max: 30 },
    { kind: "counter", key: "stools", label: "Evacuações", max: 30 },
    { kind: "counter", key: "sleepHours", label: "Sono do bebê", unit: "h", max: 24 },
    {
      kind: "scale",
      key: "fussiness",
      label: "Irritação",
      min: 0,
      max: 3,
      labels: { 0: "Calmo", 1: "Um pouco", 2: "Bastante", 3: "Muito" },
    },
  ],
};

const templateChild: LifeStageCheckTemplate = {
  stage: "child",
  label: "Check-in da criança",
  hint: "Refeições, sono, disposição e evacuações.",
  fields: [
    { kind: "counter", key: "feedings", label: "Refeições", max: 30 },
    { kind: "counter", key: "sleepHours", label: "Horas de sono", unit: "h", max: 24 },
    { kind: "counter", key: "stools", label: "Evacuações", max: 30 },
    {
      kind: "scale",
      key: "fussiness",
      label: "Disposição",
      min: 0,
      max: 3,
      labels: { 0: "Ótima", 1: "Boa", 2: "Irritado", 3: "Muito irritado" },
    },
  ],
};

export function lifeStageCheckTemplate(
  stage: CareLifeStage | null | undefined,
): LifeStageCheckTemplate | null {
  switch (stage) {
    case "pregnancy":
      return templatePregnancy;
    case "postpartum":
      return templatePostpartum;
    case "infant":
      return templateInfant;
    case "child":
      return templateChild;
    default:
      return null;
  }
}

/** Valida os dados conforme o estágio (descarta campos estranhos). */
export function validateLifeStageCheckData(
  stage: CareLifeStage,
  raw: unknown,
): Record<string, unknown> | null {
  const schema =
    stage === "pregnancy"
      ? pregnancyCheckSchema
      : stage === "postpartum"
        ? postpartumCheckSchema
        : stage === "infant" || stage === "child"
          ? infantCheckSchema
          : null;
  if (!schema) return null;
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const allowed = new Set(Object.keys(schema.shape));
  const filtered = Object.fromEntries(
    Object.entries(source).filter(([key]) => allowed.has(key)),
  );
  const parsed = schema.safeParse(filtered);
  if (!parsed.success) return null;
  const clean = Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value != null),
  );
  return Object.keys(clean).length > 0 ? clean : null;}

const URINE_LABELS: Record<string, string> = {
  pale: "clara",
  yellow: "amarela",
  dark: "amarela escura",
  amber: "âmbar",
};

/** Linha humana para o prompt do assistente. */
export function formatLifeStageCheckLine(
  stage: CareLifeStage,
  data: Record<string, unknown>,
): string {
  const bits: string[] = [];
  const num = (key: string): number | null => {
    const value = data[key];
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const bool = (key: string): boolean | null =>
    typeof data[key] === "boolean" ? (data[key] as boolean) : null;

  if (stage === "pregnancy") {
    const movement = num("fetalMovement");
    if (movement != null) {
      bits.push(
        `movimentos do bebê: ${
          ["não senti", "menos que o normal", "normal", "mais que o normal"][
            movement
          ] ?? movement
        }`,
      );
    }
    const sys = num("systolic");
    const dia = num("diastolic");
    if (sys != null && dia != null) bits.push(`pressão ${sys}/${dia} mmHg`);
    const swelling = num("swelling");
    if (swelling != null) {
      bits.push(
        `inchaço: ${["nenhum", "leve", "moderado", "intenso"][swelling] ?? swelling}`,
      );
    }
    const contractions = bool("contractions");
    if (contractions === true) bits.push("sentiu contrações");
    const mood = num("mood");
    if (mood != null) bits.push(`humor ${MOOD_SCALE[mood as 1 | 2 | 3 | 4 | 5] ?? mood}`);
    const notes = typeof data.notes === "string" ? data.notes : null;
    if (notes) bits.push(`relato: ${notes.slice(0, 200)}`);
    return bits.length ? `- gestação: ${bits.join(" · ")}` : "- gestação: sem dados";
  }

  if (stage === "postpartum") {
    const bf = num("breastfeedingCount");
    if (bf != null) bits.push(`${bf} mamadas`);
    const difficulty = num("breastfeedingDifficulty");
    if (difficulty != null) {
      bits.push(
        `dificuldade para amamentar: ${["nenhuma", "leve", "moderada", "intensa"][difficulty] ?? difficulty}`,
      );
    }
    const lochia = typeof data.lochia === "string" ? data.lochia : null;
    if (lochia) {
      const label: Record<string, string> = {
        light: "leve",
        moderate: "moderado",
        heavy: "intenso",
        absent: "ausente",
      };
      bits.push(`sangramento pós-parto ${label[lochia] ?? lochia}`);
    }
    const sleep = num("sleepHours");
    if (sleep != null) bits.push(`sono ${sleep}h`);
    const mood = num("mood");
    if (mood != null) bits.push(`humor ${MOOD_SCALE[mood as 1 | 2 | 3 | 4 | 5] ?? mood}`);
    const notes = typeof data.notes === "string" ? data.notes : null;
    if (notes) bits.push(`relato: ${notes.slice(0, 200)}`);
    return bits.length ? `- pós-parto: ${bits.join(" · ")}` : "- pós-parto: sem dados";
  }

  if (stage === "infant" || stage === "child") {
    const feedings = num("feedings");
    if (feedings != null) {
      bits.push(
        stage === "infant" ? `${feedings} mamadas/refeições` : `${feedings} refeições`,
      );
    }
    const wet = num("wetDiapers");
    if (wet != null) bits.push(`${wet} fraldas molhadas`);
    const stools = num("stools");
    if (stools != null) bits.push(`${stools} evacuações`);
    const sleep = num("sleepHours");
    if (sleep != null) bits.push(`sono ${sleep}h`);
    const fussiness = num("fussiness");
    if (fussiness != null) {
      bits.push(
        stage === "infant"
          ? `irritação: ${["calmo", "leve", "bastante", "muita"][fussiness] ?? fussiness}`
          : `disposição: ${["ótima", "boa", "irritado", "muito irritado"][fussiness] ?? fussiness}`,
      );
    }
    const temperature = num("temperatureC");
    if (temperature != null) bits.push(`temperatura ${temperature}°C`);
    const notes = typeof data.notes === "string" ? data.notes : null;
    if (notes) bits.push(`relato: ${notes.slice(0, 200)}`);
    const label = stage === "infant" ? "bebê" : "criança";
    return bits.length ? `- ${label}: ${bits.join(" · ")}` : `- ${label}: sem dados`;
  }

  return "";
}

export { URINE_LABELS };
