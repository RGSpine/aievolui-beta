import { z } from "zod";

/** Canais suportados pelo Command Bus (WhatsApp/Telegram = terreno preparado). */
export const commandChannelSchema = z.enum(["app", "whatsapp", "telegram"]);
export type CommandChannel = z.infer<typeof commandChannelSchema>;

export const commandSubjectKindSchema = z.enum(["professional", "patient"]);
export type CommandSubjectKind = z.infer<typeof commandSubjectKindSchema>;

export const commandMediaPartSchema = z.object({
  kind: z.enum(["audio", "image", "pdf", "file"]),
  mimeType: z.string().max(120),
  /** Base64 ou URL interna — handlers decidem. */
  data: z.string().max(12_000_000).optional(),
  fileName: z.string().max(260).optional(),
});
export type CommandMediaPart = z.infer<typeof commandMediaPartSchema>;

/**
 * Envelope canal-agnóstico. Handlers não conhecem WhatsApp —
 * só recebem este contrato + contexto autenticado.
 */
export const channelEnvelopeSchema = z.object({
  channel: commandChannelSchema,
  messageId: z.string().min(1).max(200),
  subjectKey: z.string().min(1).max(120),
  subjectKind: commandSubjectKindSchema,
  healthProfileId: z.string().min(1).max(80).optional(),
  text: z.string().max(12_000).optional(),
  media: z.array(commandMediaPartSchema).max(8).optional(),
  /**
   * auto = aplica mutações na hora (UI web atual).
   * draft = grava PendingAction e espera Confirmar.
   */
  applyMode: z.enum(["auto", "draft"]).default("auto"),
  capabilities: z
    .object({
      buttons: z.boolean().optional(),
      lists: z.boolean().optional(),
      location: z.boolean().optional(),
    })
    .optional(),
});
export type ChannelEnvelope = z.infer<typeof channelEnvelopeSchema>;

export const commandIntentSchema = z.enum([
  "b2c.health_chat",
  "b2c.health_intake",
  "b2c.health_journal",
  "b2b.agenda_intake",
  "b2b.yield_intake",
  "b2b.finance_extract",
  "b2b.evolution_stub",
  "b2b.documents_stub",
  "commerce.compare_prices",
  "system.emergency_r2",
]);
export type CommandIntent = z.infer<typeof commandIntentSchema>;

export type CommandReplyResult = {
  kind: "reply";
  text: string;
  data?: Record<string, unknown>;
};

export type CommandDraftResult = {
  kind: "draft";
  text: string;
  pendingActionId: string;
  nonce: string;
  expiresAt: string;
  data?: Record<string, unknown>;
};

export type CommandJobResult = {
  kind: "job";
  text: string;
  jobId: string;
  data?: Record<string, unknown>;
};

export type CommandErrorResult = {
  kind: "error";
  text: string;
  status: number;
  data?: Record<string, unknown>;
};

export type CommandResult =
  | CommandReplyResult
  | CommandDraftResult
  | CommandJobResult
  | CommandErrorResult;

export type CommandHandlerContext = {
  envelope: ChannelEnvelope;
  /** Intenção já resolvida pelo router (ou explícita). */
  intent: CommandIntent;
};

export type CommandHandler = (
  ctx: CommandHandlerContext,
) => Promise<CommandResult>;
