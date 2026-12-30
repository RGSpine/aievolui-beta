import { dispatchCommand } from "@/lib/commands/router";
import { resolveCommandIntent } from "@/lib/commands/router";
import type { ChannelEnvelope, CommandResult } from "@/lib/commands/types";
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
import { touchCustomerWindow } from "@/lib/channels/whatsapp/window";
import {
  deliverAndRecord,
  renderForWhatsapp,
  type RenderedReply,
} from "@/lib/channels/whatsapp/delivery";
import { downloadWhatsappMedia } from "@/lib/channels/whatsapp/cloud-api";
import { detectOptOutIntent, optOutReply, setWhatsappOptOut } from "@/lib/channels/whatsapp/opt-out";
import { recordWhatsappIntentMetric } from "@/lib/channels/whatsapp/metrics";
import {
  audienceForRole,
  audienceMismatch,
  buildAudienceRedirect,
  resolveAudienceForNumber,
} from "@/lib/channels/whatsapp/numbers";
import {
  WHATSAPP_MEDIA_MAX_BYTES,
  baseMimeType,
  guessMimeFromFileName,
  normalizeAudioMime,
  normalizeDocumentMime,
} from "@/lib/channels/whatsapp/media";

/**
 * Traduz mensagens do WhatsApp em comandos do Command Bus.
 *
 * Nenhum handler sabe que o canal é WhatsApp: o adaptador monta o
 * `ChannelEnvelope` e chama `dispatchCommand`. Isso garante que "marcar
 * vacina como feita" no WhatsApp produza exatamente o mesmo efeito no app.
 *
 * PR 3: além de gerar a resposta, entrega pela Cloud API. A geração fica
 * separada (`processWhatsappInboundMessage`) da entrega (`deliverAndRecord`),
 * para que o ledger sobreviva a uma falha de rede na hora do envio.
 */

export type WhatsappProcessOutcome = {
  messageId: string;
  status: "processed" | "duplicate" | "unlinked" | "failed";
  intent: string | null;
  replyText: string;
  replyButtons?: Array<{ id: string; title: string }> | null;
  /** Preenchido quando a resposta não pôde ser entregue. */
  deliveryError?: string;
  /** Linha do ledger desta mensagem (auditoria de entrega). */
  ledgerId?: string;
};

function envelopeFromMessage(params: {
  message: WhatsappInboundMessage;
  patientId: string;
  healthProfileId?: string;
  media?: { base64: string; mimeType: string } | null;
}): ChannelEnvelope {
  const { message } = params;
  const isText = message.content.kind === "text" && !message.replyId;
  return {
    channel: "whatsapp",
    messageId: message.id,
    subjectKey: params.patientId,
    subjectKind: "patient",
    ...(params.healthProfileId ? { healthProfileId: params.healthProfileId } : {}),
    ...(isText && message.content.kind === "text"
      ? { text: message.content.body }
      : {}),
    ...(params.media
      ? {
          media: [
            {
              kind:
                message.content.kind === "audio"
                  ? ("audio" as const)
                  : message.content.kind === "image"
                    ? ("image" as const)
                    : message.content.kind === "document"
                      ? ("pdf" as const)
                      : ("file" as const),
              mimeType: params.media.mimeType,
              data: params.media.base64,
            },
          ],
        }
      : {}),
    // WhatsApp é canal assíncrono: mutação sempre como rascunho confirmável.
    applyMode: "draft",
    capabilities: { buttons: true, lists: true, location: false },
  };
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

/** Baixa a mídia recebida (se houver) para que o handler receba base64. */
async function fetchInboundMedia(
  message: WhatsappInboundMessage,
): Promise<{ base64: string; mimeType: string } | null> {
  if (message.content.kind === "text") return null;
  const media = await downloadWhatsappMedia({
    mediaId: message.content.id,
    maxBytes: WHATSAPP_MEDIA_MAX_BYTES,
  });
  if (!media) return null;
  return {
    base64: media.data.toString("base64"),
    mimeType: normalizeMediaForHandler({
      kind: message.content.kind,
      mimeType: media.mimeType ?? message.content.mimeType,
      fileName: message.content.fileName,
    }),
  };
}

/**
 * Ajusta o MIME da Meta para o que os handlers do app esperam.
 *
 * Áudio de voz chega como `audio/ogg; codecs=opus`; sem tirar os parâmetros
 * o handler do relato recusa com "Formato de áudio não suportado". Documento
 * sem `mime_type` cai para `application/pdf` (é o único tipo que aceitamos
 * como `pdf` no envelope).
 */
export function normalizeMediaForHandler(params: {
  kind: "audio" | "image" | "document" | "other";
  mimeType: string | null | undefined;
  fileName?: string | null;
}): string {
  const fromName = guessMimeFromFileName(params.fileName);
  const raw = params.mimeType || fromName;

  if (params.kind === "audio") {
    return normalizeAudioMime(raw) ?? "audio/ogg";
  }
  if (params.kind === "image") {
    const base = baseMimeType(raw) || "image/jpeg";
    return base.startsWith("image/") ? base : "image/jpeg";
  }
  if (params.kind === "document") {
    if (normalizeDocumentMime(raw) === "pdf") return "application/pdf";
    return baseMimeType(raw) || "application/octet-stream";
  }
  return baseMimeType(raw) || "application/octet-stream";
}

/**
 * Processa uma mensagem e devolve a resposta **sem enviar**. O envio fica em
 * `processAndDeliverWhatsappMessage`; manter separado permite testar o
 * roteamento inteiro sem rede.
 */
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

  const phoneE164 =
    identity.kind === "linked" ? identity.identity.phoneE164 : identity.phoneE164;
  // Mensagem do usuário reabre/estende a janela de 24h.
  await touchCustomerWindow(phoneE164);

  const fromHash = hashPhone(phoneE164);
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
      replyButtons: claim.replyButtons ?? null,
      ledgerId: claim.id,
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

  /**
   * Opt-out (PR 5): `parar` / `voltar` precisam funcionar **antes** de
   * qualquer regra de identidade, porque são a saída do canal. Só a
   * mensagem reativa é respondida; o resto do canal fica bloqueado para
   * envios proativos.
   */
  if (message.content.kind === "text" && !message.replyId) {
    const optIntent = detectOptOutIntent(message.content.body);
    if (optIntent) {
      const phone =
        identity.kind === "linked" ? identity.identity.phoneE164 : identity.phoneE164;
      await setWhatsappOptOut({
        phoneE164: phone,
        optedOut: optIntent === "opt_out",
      }).catch(() => false);
      const replyText = optOutReply(optIntent);
      await completeInboundMessage({
        id: claim.id,
        intent: `system.opt_${optIntent}`,
        replyText,
      });
      return {
        messageId: message.id,
        status: "processed",
        intent: `system.opt_${optIntent}`,
        replyText,
        ledgerId: claim.id,
      };
    }
  }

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
      ledgerId: claim.id,
    };
  }

  // Número errado para o público da conta (PR 5): não bloqueia — a pessoa
  // pode ter salvo o contato errado — mas avisa para onde mandar da próxima
  // vez. Sem isso, o médico conversaria no canal Família sem perceber.
  if (message.phoneNumberId) {
    const audience = audienceMismatch({
      inboundPhoneNumberId: message.phoneNumberId,
      role: identity.identity.role,
    });
    if (audience.mismatch) {
      const expected = audienceForRole(identity.identity.role);
      const replyText = buildAudienceRedirect(expected);
      await completeInboundMessage({
        id: claim.id,
        intent: "system.audience_redirect",
        replyText,
      });
      await recordWhatsappIntentMetric({
        intent: "system.audience_redirect",
        outcome: "processed",
      });
      return {
        messageId: message.id,
        status: "processed",
        intent: "system.audience_redirect",
        replyText,
        ledgerId: claim.id,
      };
    }
  }

  // Clique em botão Confirmar/Ajustar/Descartar (Onda 2, PR 2):
  // resolve o PendingAction em vez de virar um comando novo.
  const button = parsePendingActionReplyId(message.replyId);
  if (button) {
    let result: CommandResult;
    try {
      result = await handlePendingActionReply({
        replyId: message.replyId!,
        subjectKey: identity.patientId,
      });
    } catch (err) {
      const error = err instanceof Error ? err.message : "Erro inesperado.";
      await failInboundMessage({
        id: claim.id,
        intent: `system.pending_${button.action}`,
        error,
      });
      console.error(
        JSON.stringify({
          event: "whatsapp.button_failed",
          messageId: message.id,
          error,
        }),
      );
      return {
        messageId: message.id,
        status: "failed",
        intent: `system.pending_${button.action}`,
        replyText:
          "Tive um problema para concluir. Abra o app para conferir o estado.",
      };
    }

    const reply = await renderForWhatsapp(result);
    const intent = `system.pending_${button.action}`;
    await completeInboundMessage({
      id: claim.id,
      intent,
      replyText: reply.text,
      replyButtons: reply.buttons,
    });
    return {
      messageId: message.id,
      status: result.kind === "error" ? "failed" : "processed",
      intent,
      replyText: reply.text,
      replyButtons: reply.buttons,
      ledgerId: claim.id,
    };
  }

  const media = await fetchInboundMedia(message);
  if (!media && message.content.kind !== "text") {
    // Mídia não baixou (arquivo grande, falha de rede na Meta ou mídia
    // expirada): dizer isso é melhor do que cair em "envie áudio ou imagem".
    const replyText =
      "Não consegui baixar esse arquivo (grande demais ou expirado). " +
      "Tente enviar de novo ou envie pelo app.";
    await failInboundMessage({
      id: claim.id,
      intent: "system.media_download_failed",
      error: `media download failed (${message.content.kind})`,
    });
    return {
      messageId: message.id,
      status: "failed",
      intent: "system.media_download_failed",
      replyText,
      ledgerId: claim.id,
    };
  }

  const envelope = envelopeFromMessage({
    message,
    patientId: identity.patientId,
    healthProfileId: identity.primaryHealthProfileId ?? undefined,
    media,
  });

  let intent: string | null = null;
  try {
    intent = resolveCommandIntent({ envelope });
    const result = await dispatchCommand({ envelope });
    const reply = await renderForWhatsapp(result);
    await completeInboundMessage({
      id: claim.id,
      intent,
      replyText: reply.text,
      replyButtons: reply.buttons,
    });
    return {
      messageId: message.id,
      status: "processed",
      intent,
      replyText: reply.text,
      replyButtons: reply.buttons,
      ledgerId: claim.id,
    };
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
      ledgerId: claim.id,
    };
  }
}

/**
 * Processa **e** entrega pela Cloud API (PR 3).
 *
 * A Meta exige 200 em poucos segundos. Se a entrega demorar, ela reentrega:
 * o ledger devolve a resposta já gerada e a gente só reenvia, sem recalcular.
 */
export async function processAndDeliverWhatsappMessage(
  message: WhatsappInboundMessage,
): Promise<WhatsappProcessOutcome> {
  const outcome = await processWhatsappInboundMessage(message);
  await recordWhatsappIntentMetric({
    intent: outcome.intent,
    outcome: outcome.status,
  });
  if (!outcome.replyText.trim()) return outcome;

  const reply: RenderedReply = {
    text: outcome.replyText,
    buttons: outcome.replyButtons ?? null,
  };
  const delivery = await deliverAndRecord({
    ledgerId: outcome.ledgerId ?? "",
    to: message.from,
    reply,
    inReplyToMessageId: message.id,
    audience: resolveAudienceForNumber(message.phoneNumberId) ?? undefined,
  });
  if (!delivery.delivered) {
    await recordWhatsappIntentMetric({
      intent: outcome.intent,
      outcome: "undelivered",
    });
    return { ...outcome, deliveryError: delivery.reason };
  }
  return outcome;
}

export async function processWhatsappWebhookMessages(
  messages: WhatsappInboundMessage[],
): Promise<WhatsappProcessOutcome[]> {
  const out: WhatsappProcessOutcome[] = [];
  // Sequencial de propósito: WhatsApp exige ordem por conversa e o volume
  // por mensagem é baixo. A Meta já limita o paralelismo no lado dela.
  for (const message of messages) {
    out.push(await processAndDeliverWhatsappMessage(message));
  }
  return out;
}
