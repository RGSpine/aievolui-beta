import { dispatchCommand } from "@/lib/commands/router";
import { resolveCommandIntent } from "@/lib/commands/router";
import type { ChannelEnvelope, CommandResult } from "@/lib/commands/types";
import { whatsappChannelRenderer } from "@/lib/channels/whatsapp/renderer";
import {
  claimInboundMessage,
  completeInboundMessage,
  failInboundMessage,
} from "@/lib/channels/whatsapp/inbound-ledger";
import {
  buildLinkingInstruction,
  resolveWhatsappIdentity,
} from "@/lib/channels/whatsapp/identity";
import { hashPhone } from "@/lib/channels/whatsapp/signature";
import type { WhatsappInboundMessage } from "@/lib/channels/whatsapp/payload";
import { consumeWhatsappLinkCode } from "@/lib/channels/whatsapp/link";
import {
  handlePendingActionReply,
  parsePendingActionReplyId,
} from "@/lib/commands/pending-action-buttons";

/**
 * Traduz mensagens do WhatsApp em comandos do Command Bus.
 *
 * Nenhum handler sabe que o canal é WhatsApp: o adaptador monta o
 * `ChannelEnvelope` e chama `dispatchCommand`. Isso garante que "marcar
 * vacina como feita" no WhatsApp produza exatamente o mesmo efeito no app.
 */

export type WhatsappProcessOutcome = {
  messageId: string;
  status: "processed" | "duplicate" | "unlinked" | "failed";
  intent: string | null;
  replyText: string;
};

function envelopeFromMessage(params: {
  message: WhatsappInboundMessage;
  patientId: string;
  healthProfileId?: string;
}): ChannelEnvelope {
  const { message } = params;
  return {
    channel: "whatsapp",
    messageId: message.id,
    subjectKey: params.patientId,
    subjectKind: "patient",
    ...(params.healthProfileId ? { healthProfileId: params.healthProfileId } : {}),
    ...(message.content.kind === "text" ? { text: message.content.body } : {}),
    ...(message.content.kind !== "text"
      ? {
          media: [
            {
              kind:
                message.content.kind === "audio"
                  ? "audio"
                  : message.content.kind === "image"
                    ? "image"
                    : message.content.kind === "document"
                      ? "pdf"
                      : "file",
              mimeType: message.content.mimeType ?? "application/octet-stream",
            },
          ],
        }
      : {}),
    // WhatsApp é canal assíncrono: mutação sempre como rascunho confirmável.
    applyMode: "draft",
    capabilities: { buttons: true, lists: true, location: false },
  };
}

function renderReply(result: CommandResult): string {
  const rendered = whatsappChannelRenderer.render(result);
  if (rendered instanceof Promise) {
    return "Não consegui responder agora. Tente novamente em instantes.";
  }
  if (rendered.format === "whatsapp_text") return rendered.text;
  if (rendered.format === "noop") return "";
  return "Mensagem recebida.";
}

const LINK_COMMAND = /^vincular\s+(.+)$/i;

/**
 * Vínculo por código (`vincular ABCD-1234`) precisa rodar antes da
 * resolução de identidade: é justamente o caminho de quem ainda não está
 * vinculado.
 */
async function tryLinkByCode(
  message: WhatsappInboundMessage,
  phoneE164: string,
): Promise<WhatsappProcessOutcome | null> {
  if (message.content.kind !== "text") return null;
  const match = message.content.body.trim().match(LINK_COMMAND);
  if (!match) return null;

  const result = await consumeWhatsappLinkCode({
    code: match[1],
    phoneE164,
  });
  const replyText = result.ok
    ? [
        "Pronto! Este WhatsApp está vinculado à sua conta AI.Evolui.",
        "",
        "Você pode perguntar coisas como:",
        "· quais minhas próximas vacinas?",
        "· como foi meu último check-in?",
        "· quero registrar um relato",
      ].join("\n")
    : result.error;

  return {
    messageId: message.id,
    status: result.ok ? "processed" : "failed",
    intent: "system.link_whatsapp",
    replyText,
  };
}

export async function processWhatsappInboundMessage(
  message: WhatsappInboundMessage,
): Promise<WhatsappProcessOutcome> {
  const identity = await resolveWhatsappIdentity(message.from);

  if (identity.kind === "invalid") {
    return {
      messageId: message.id,
      status: "failed",
      intent: null,
      replyText: "Não consegui identificar seu número.",
    };
  }

  const fromHash = hashPhone(identity.kind === "linked" ? identity.identity.phoneE164 : identity.phoneE164);
  const claim = await claimInboundMessage({
    channel: "whatsapp",
    messageId: message.id,
    fromHash,
  });

  if (claim.state === "done") {
    return {
      messageId: message.id,
      status: "duplicate",
      intent: claim.intent,
      replyText: claim.replyText ?? "",
    };
  }
  if (claim.state === "processing") {
    // O mesmo messageId já está em andamento: não duplicar o comando.
    return {
      messageId: message.id,
      status: "duplicate",
      intent: null,
      replyText: "",
    };
  }

  const phoneE164 = identity.kind === "linked" ? identity.identity.phoneE164 : identity.phoneE164;
  const linked = await tryLinkByCode(message, phoneE164);
  if (linked) {
    await completeInboundMessage({
      id: claim.id,
      intent: linked.intent,
      replyText: linked.replyText,
    });
    return linked;
  }

  if (identity.kind === "unlinked") {
    const replyText = buildLinkingInstruction(identity.phoneE164);
    await completeInboundMessage({
      id: claim.id,
      intent: null,
      replyText,
    });
    return {
      messageId: message.id,
      status: "unlinked",
      intent: null,
      replyText,
    };
  }

  const envelope = envelopeFromMessage({
    message,
    patientId: identity.patientId,
    healthProfileId: identity.primaryHealthProfileId ?? undefined,
  });

  let intent: string | null = null;
  try {
    // Clique em botão Confirmar/Ajustar/Descartar (Onda 2, PR 2):
    // resolve o PendingAction em vez de virar um comando novo.
    const button = parsePendingActionReplyId(message.replyId);
    if (button) {
      const result = await handlePendingActionReply({
        replyId: message.replyId!,
        subjectKey: identity.patientId,
      });
      const buttonIntent = `system.pending_${button.action}`;
      const replyText = renderReply(result);
      await completeInboundMessage({
        id: claim.id,
        intent: buttonIntent,
        replyText,
      });
      return {
        messageId: message.id,
        status: result.kind === "error" ? "failed" : "processed",
        intent: buttonIntent,
        replyText,
      };
    }

    intent = resolveCommandIntent({ envelope });
    const result = await dispatchCommand({ envelope });
    const replyText = renderReply(result);
    await completeInboundMessage({ id: claim.id, intent, replyText });
    return { messageId: message.id, status: "processed", intent, replyText };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Erro inesperado.";
    await failInboundMessage({ id: claim.id, intent, error });
    console.error(
      JSON.stringify({ event: "whatsapp.inbound_failed", messageId: message.id, error }),
    );
    return {
      messageId: message.id,
      status: "failed",
      intent,
      replyText: "Tive um problema para processar. Tente novamente em instantes.",
    };
  }
}

export async function processWhatsappWebhookMessages(
  messages: WhatsappInboundMessage[],
): Promise<WhatsappProcessOutcome[]> {
  const out: WhatsappProcessOutcome[] = [];
  // Sequencial de propósito: WhatsApp exige ordem por conversa e o volume
  // por mensagem é baixo. A Meta já limita o paralelismo no lado dela.
  for (const message of messages) {
    out.push(await processWhatsappInboundMessage(message));
  }
  return out;
}
