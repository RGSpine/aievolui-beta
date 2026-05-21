/**
 * Schemas de artefactos de evolução — compartilhados entre web e mobile.
 * Persistência e sanitização (DOMPurify) permanecem apenas no servidor Next.
 */

import { z } from "zod";

export const EVOLUTION_ARTIFACTS_VERSION = 1 as const;

const prioritySchema = z.enum(["low", "medium", "high"]).optional();

export const professionalActionItemSchema = z.object({
  label: z.string().max(500),
  type: z.string().max(80).optional(),
  rationale: z.string().max(2000).optional(),
  priority: prioritySchema,
  dueHint: z.string().max(200).optional(),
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

export const llmEvolutionArtifactsSchema = z.object({
  hasProfessionalActions: z.boolean().optional(),
  hasPatientEducation: z.boolean().optional(),
  professionalActions: z.array(professionalActionItemSchema).optional(),
  patientHandoutBullets: z.array(z.string()).optional(),
});

export type LlmEvolutionArtifacts = z.infer<typeof llmEvolutionArtifactsSchema>;
