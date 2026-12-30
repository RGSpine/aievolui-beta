import { z } from "zod";

/**
 * Subconjunto do payload da Cloud API do WhatsApp que o adaptador consome.
 * Campos extras são ignorados (Meta adiciona coisas novas com frequência).
 */

export const whatsappInboundTextSchema = z.object({
  kind: z.literal("text"),
  body: z.string().max(12_000),
});

export const whatsappInboundMediaSchema = z.object({
  kind: z.enum(["audio", "image", "document", "other"]),
  id: z.string().max(200),
  mimeType: z.string().max(120).optional(),
  fileName: z.string().max(260).optional(),
});

export type WhatsappInboundContent =
  | z.infer<typeof whatsappInboundTextSchema>
  | z.infer<typeof whatsappInboundMediaSchema>;

export const whatsappInboundMessageSchema = z.object({
  id: z.string().min(1).max(200),
  from: z.string().min(5).max(30),
  timestamp: z.string().optional(),
  type: z.string().max(40),
  content: z.union([whatsappInboundTextSchema, whatsappInboundMediaSchema]),
  /** Botão/lista clicado (interactive reply). */
  replyId: z.string().max(200).optional(),
  /**
   * Qual número da conta recebeu (Família vs Pro). A Meta manda isso em
   * `value.metadata.phone_number_id`; o adaptador usa para responder pelo
   * mesmo número.
   */
  phoneNumberId: z.string().max(60).optional(),
});

export type WhatsappInboundMessage = z.infer<typeof whatsappInboundMessageSchema>;

const metaTextSchema = z.object({ body: z.string().optional() });

const metaMediaSchema = z.object({
  id: z.string().optional(),
  mime_type: z.string().optional(),
  filename: z.string().optional(),
  caption: z.string().optional(),
});

const metaMessageSchema = z
  .object({
    id: z.string(),
    from: z.string(),
    timestamp: z.string().optional(),
    type: z.string(),
    text: metaTextSchema.optional(),
    audio: metaMediaSchema.optional(),
    image: metaMediaSchema.optional(),
    document: metaMediaSchema.optional(),
    button: z.object({ payload: z.string().optional(), text: z.string().optional() }).optional(),
    interactive: z
      .object({
        button_reply: z.object({ id: z.string(), title: z.string() }).optional(),
        list_reply: z.object({ id: z.string(), title: z.string() }).optional(),
      })
      .optional(),
  })
  .passthrough();

export const whatsappWebhookPayloadSchema = z
  .object({
    object: z.string().optional(),
    entry: z
      .array(
        z
          .object({
            id: z.string().optional(),
            changes: z
              .array(
                z
                  .object({
                    field: z.string().optional(),
                    value: z
                      .object({
                        messaging_product: z.string().optional(),
                        metadata: z
                          .object({ phone_number_id: z.string().optional() })
                          .optional(),
                        contacts: z
                          .array(z.object({ wa_id: z.string(), profile: z.unknown().optional() }))
                          .optional(),
                        messages: z.array(metaMessageSchema).optional(),
                        statuses: z.array(z.unknown()).optional(),
                      })
                      .optional(),
                  })
                  .passthrough(),
              )
              .optional(),
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough();

export type WhatsappWebhookPayload = z.infer<typeof whatsappWebhookPayloadSchema>;

function mediaKind(type: string): "audio" | "image" | "document" | "other" {
  if (type === "audio" || type === "voice") return "audio";
  if (type === "image" || type === "sticker") return "image";
  if (type === "document") return "document";
  return "other";
}

function metaMediaToContent(
  message: z.infer<typeof metaMessageSchema>,
): z.infer<typeof whatsappInboundMediaSchema> | null {
  const media =
    message.audio ?? message.image ?? message.document ?? null;
  if (!media?.id) return null;
  return {
    kind: mediaKind(message.type),
    id: media.id,
    mimeType: media.mime_type?.slice(0, 120),
    fileName: media.filename?.slice(0, 260),
  };
}

/**
 * Extrai mensagens de texto/mídia do payload bruto.
 * Ignora statuses, reações e eventos que não pedem ação.
 */
export function extractInboundMessages(
  payload: unknown,
): WhatsappInboundMessage[] {
  const parsed = whatsappWebhookPayloadSchema.safeParse(payload);
  if (!parsed.success) return [];

  const out: WhatsappInboundMessage[] = [];
  for (const entry of parsed.data.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const phoneNumberId = change.value?.metadata?.phone_number_id;
      for (const message of change.value?.messages ?? []) {
        const replyId =
          message.interactive?.button_reply?.id ??
          message.interactive?.list_reply?.id ??
          message.button?.payload;

        if (message.type === "text") {
          const body = message.text?.body?.trim();
          if (!body) continue;
          out.push({
            id: message.id,
            from: message.from,
            timestamp: message.timestamp,
            type: message.type,
            content: { kind: "text", body },
            replyId,
            phoneNumberId,
          });
          continue;
        }

        const content = metaMediaToContent(message);
        if (content) {
          out.push({
            id: message.id,
            from: message.from,
            timestamp: message.timestamp,
            type: message.type,
            content,
            replyId,
            phoneNumberId,
          });
          continue;
        }

        // Botão/lista sem mídia: trata como texto "Confirmar" etc.
        if (replyId) {
          out.push({
            id: message.id,
            from: message.from,
            timestamp: message.timestamp,
            type: message.type,
            content: { kind: "text", body: replyId },
            replyId,
            phoneNumberId,
          });
        }
      }
    }
  }
  return out;
}
