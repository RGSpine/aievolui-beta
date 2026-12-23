import { whatsappChannelRenderer } from "@/lib/channels/whatsapp/renderer";
import {
  sendWhatsappButtons,
  sendWhatsappText,
  type SendResult,
} from "@/lib/channels/whatsapp/cloud-api";
import type { LedgerButton } from "@/lib/channels/whatsapp/inbound-ledger";
import { markInboundMessageDelivered } from "@/lib/channels/whatsapp/inbound-ledger";
import { getCustomerWindowStatus } from "@/lib/channels/whatsapp/window";
import { enforceRateLimit, WHATSAPP_OUTBOUND_RATE_LIMIT } from "@/lib/rate-limit";
import type { CommandResult } from "@/lib/commands/types";
import type { WhatsappAudience } from "@/lib/channels/whatsapp/numbers";

/**
 * Entrega da resposta no WhatsApp (Onda 2, PR 3).
 *
 * Separa **o que responder** (renderer) de **como entregar** (Cloud API +
 * janela de 24h + rate limit). O webhook chama `deliverRenderedReply` depois
 * de gravar a resposta no ledger — a reentrega da Meta reenvia a mesma coisa.
 */

export type RenderedReply = {
  text: string;
  buttons: LedgerButton[] | null;
};

/** Renderiza o `CommandResult` para o canal (nunca lança). */
export async function renderForWhatsapp(
  result: CommandResult,
): Promise<RenderedReply> {
  try {
    const rendered = await whatsappChannelRenderer.render(result);
    if (rendered.format === "whatsapp_text") {
      return { text: rendered.text, buttons: rendered.buttons ?? null };
    }
    if (rendered.format === "noop") return { text: "", buttons: null };
    return { text: result.text, buttons: null };
  } catch {
    return { text: result.text, buttons: null };
  }
}

export type DeliveryOutcome =
  | { delivered: true; messageId: string }
  | { delivered: false; reason: string };

/**
 * Envia a resposta. Falhas são logadas e devolvidas, nunca relançadas: a
 * resposta já está no ledger e o webhook precisa devolver 200 à Meta.
 */
export async function deliverRenderedReply(params: {
  to: string;
  reply: RenderedReply;
  inReplyToMessageId?: string;
  audience?: WhatsappAudience;
}): Promise<DeliveryOutcome> {
  if (!params.reply.text.trim()) {
    return { delivered: false, reason: "Resposta vazia." };
  }

  const rl = await enforceRateLimit(
    `whatsapp:outbound:${params.to}`,
    WHATSAPP_OUTBOUND_RATE_LIMIT,
  );
  if (!rl.allowed) {
    console.warn(
      JSON.stringify({
        event: "whatsapp.outbound_rate_limited",
        retryIn: rl.resetIn,
      }),
    );
    return { delivered: false, reason: "Rate limit de envio." };
  }

  const window = await getCustomerWindowStatus(params.to);
  if (!window.open) {
    // Fora de 24h só template aprovado; texto livre seria rejeitado pela Meta.
    console.warn(
      JSON.stringify({ event: "whatsapp.window_closed", reason: window.reason }),
    );
    return { delivered: false, reason: window.reason };
  }

  const buttons = params.reply.buttons ?? [];
  const result: SendResult =
    buttons.length > 0
      ? await sendWhatsappButtons({
          to: params.to,
          body: params.reply.text,
          buttons,
          replyToMessageId: params.inReplyToMessageId,
          audience: params.audience,
        })
      : await sendWhatsappText({
          to: params.to,
          body: params.reply.text,
          replyToMessageId: params.inReplyToMessageId,
          audience: params.audience,
        });

  if (!result.sent) {
    console.error(
      JSON.stringify({ event: "whatsapp.delivery_failed", reason: result.reason }),
    );
    return { delivered: false, reason: result.reason };
  }
  return { delivered: true, messageId: result.messageId };
}

/**
 * Entrega + registra o `outbound_message_id` no ledger. Usado pelo webhook.
 * Idempotente: reentrega da Meta gera uma resposta nova (mesmo texto/botões),
 * mas o ledger guarda só a última — o conteúdo já não é recalculado.
 */
export async function deliverAndRecord(params: {
  ledgerId: string;
  to: string;
  reply: RenderedReply;
  inReplyToMessageId?: string;
  audience?: WhatsappAudience;
}): Promise<DeliveryOutcome> {
  const outcome = await deliverRenderedReply({
    to: params.to,
    reply: params.reply,
    inReplyToMessageId: params.inReplyToMessageId,
    audience: params.audience,
  });
  if (outcome.delivered && params.ledgerId) {
    await markInboundMessageDelivered({
      id: params.ledgerId,
      outboundMessageId: outcome.messageId,
    }).catch(() => {
      // Coluna é auditoria; falha aqui não invalida a entrega.
    });
  }
  return outcome;
}
