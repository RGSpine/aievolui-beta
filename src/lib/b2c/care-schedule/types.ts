import { z } from "zod";

export const careScheduleKindSchema = z.enum([
  "VACCINE",
  "MILESTONE",
  "APPOINTMENT",
  "CUSTOM",
]);
export type CareScheduleKind = z.infer<typeof careScheduleKindSchema>;

export const careScheduleStatusSchema = z.enum(["PENDING", "DONE", "SKIPPED"]);
export type CareScheduleStatus = z.infer<typeof careScheduleStatusSchema>;

export const CARE_SCHEDULE_KIND_LABELS: Record<CareScheduleKind, string> = {
  VACCINE: "Vacina",
  MILESTONE: "Marco",
  APPOINTMENT: "Consulta",
  CUSTOM: "Outro",
};

/** Item de referência vindo de um provider (PNI, DNPM, pré-natal). */
export const careReferenceItemSchema = z.object({
  referenceCode: z.string().min(1).max(80),
  kind: careScheduleKindSchema,
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional().nullable(),
  /** Deslocamento em dias a partir da âncora (nascimento ou DUM). */
  ageDaysOffset: z.number().int().min(-30).max(365 * 20),
  windowDaysBefore: z.number().int().min(0).max(365).default(0),
  windowDaysAfter: z.number().int().min(0).max(365).default(30),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});
export type CareReferenceItem = z.infer<typeof careReferenceItemSchema>;

export type CareScheduleProvider = {
  id: string;
  label: string;
  /** Aplica a perfis com este ciclo de vida. */
  appliesTo: (ctx: {
    lifeStage?: string | null;
    relationship?: string | null;
    ageMonths?: number | null;
    hasPregnancy?: boolean;
    hasDelivery?: boolean;
  }) => boolean;
  items: CareReferenceItem[];
};

export type CareScheduleItemView = {
  id: string;
  kind: CareScheduleKind;
  title: string;
  description: string | null;
  dueAt: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  status: CareScheduleStatus;
  completedAt: string | null;
  source: string;
  referenceCode: string | null;
};
