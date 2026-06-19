import { z } from "zod";
import {
  appointmentCareSettingSchema,
  appointmentConfirmationStatusSchema,
  appointmentNotesSchema,
  appointmentPriceCentsSchema,
  appointmentVisitKindSchema,
} from "@/lib/appointment-fields-schema";

export const schedulingIntentItemSchema = z.object({
  patientNameGuess: z.string().max(200).nullable().optional(),
  dateExpression: z.string().max(200).nullable().optional(),
  timeExpression: z.string().max(64).nullable().optional(),
  durationMinutes: z.number().int().min(15).max(480).nullable().optional(),
  title: z.string().max(500).nullable().optional(),
  visitKind: appointmentVisitKindSchema.nullable().optional(),
  careSetting: appointmentCareSettingSchema.nullable().optional(),
  priceCents: appointmentPriceCentsSchema,
  notes: appointmentNotesSchema,
  serviceNameGuess: z.string().max(200).nullable().optional(),
  confirmationStatus: appointmentConfirmationStatusSchema.nullable().optional(),
});

export const schedulingModelOutputSchema = z.object({
  action: z.enum(["create", "none", "ambiguous"]).default("ambiguous"),
  appointments: z.array(schedulingIntentItemSchema).max(8).default([]),
  transcriptOrSummary: z.string().max(2000).nullable().optional(),
  confidenceOverall: z.number().min(0).max(1).default(0),
});

export type SchedulingModelOutput = z.infer<typeof schedulingModelOutputSchema>;
export type SchedulingIntentItem = z.infer<typeof schedulingIntentItemSchema>;
