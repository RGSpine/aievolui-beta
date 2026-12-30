/**
 * Camada fina de HTTP sobre a Cloud API do WhatsApp.
 *
 * - Envio de texto (resposta ao inbound) — PR 3.
 * - Download de mídia recebida — PR 3 (o webhook só traz um `id`).
 * - Envio de botões interativos — PR 3 (rascunhos Confirmar/Ajustar/Descartar).
 *
 * Sem env configurada, tudo devolve `{ sent: false }` / `null` em vez de
 * lançar: webhook e testes unitários nunca dependem da Meta estar de pé.
 */

import {
  resolvePhoneNumberIdFor,
  type WhatsappAudience,
} from "@/lib/channels/whatsapp/numbers";

const GRAPH_VERSION = "v21.0";

export type SendResult =
  | { sent: true; messageId: string }
  | { sent: false; reason: string };

type CloudApiResponse = {
  messages?: Array<{ id?: string }>;
  error?: { message?: string; code?: number };
};

function readCredentials():
  | { ok: true; token: string; phoneNumberId: string }
  | { ok: false; reason: string } {
  const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) {
    return { ok: false, reason: "Cloud API não configurada." };
  }
  return { ok: true, token, phoneNumberId };
}

async function postMessage(
  body: Record<string, unknown>,
  audience?: WhatsappAudience,
): Promise<SendResult> {
  const creds = readCredentials();
  if (!creds.ok) return { sent: false, reason: creds.reason };

  // Responde pelo mesmo público que recebeu: se o médico escreveu para o
  // número Pro, a resposta sai pelo Pro. Sem isso, o cliente recebe de um
  // contato que não reconhece.
  const phoneNumberId =
    (audience && resolvePhoneNumberIdFor(audience)) || creds.phoneNumberId;

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    const json = (await res.json().catch(() => ({}))) as CloudApiResponse;
    if (!res.ok) {
      console.error(
        JSON.stringify({
          event: "whatsapp.send_failed",
          status: res.status,
          code: json.error?.code,
          error: json.error?.message,
        }),
      );
      return { sent: false, reason: json.error?.message ?? `HTTP ${res.status}` };
    }
    return { sent: true, messageId: json.messages?.[0]?.id ?? "" };
  } catch (err) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "Erro de rede.",
    };
  }
}

export async function sendWhatsappText(params: {
  to: string;
  body: string;
  /** Cita a mensagem recebida (`context.message_id`). */
  replyToMessageId?: string;
  /** Número de saída (Família/Pro). Sem ele, usa o fallback de env. */
  audience?: WhatsappAudience;
}): Promise<SendResult> {
  const body = params.body.slice(0, 4096);
  if (!body.trim()) return { sent: false, reason: "Mensagem vazia." };
  return postMessage({
    messaging_product: "whatsapp",
    // A Meta mudou o nome do campo: `recipient_type` ainda é aceito como `to`.
    to: params.to.replace(/^\+/, ""),
    type: "text",
    text: { preview_url: false, body },
    ...(params.replyToMessageId
      ? { context: { message_id: params.replyToMessageId } }
      : {}),
  }, params.audience);
}

export type WhatsappButton = { id: string; title: string };

/**
 * Mensagem interativa com até 3 botões.
 *
 * `replyId` máximo 256 chars (Meta) e `title` máximo 20 chars. O conteúdo
 * textual já vai no `body`, então os botões só sinalizam a ação.
 */
export async function sendWhatsappButtons(params: {
  to: string;
  body: string;
  buttons: WhatsappButton[];
  replyToMessageId?: string;
  audience?: WhatsappAudience;
}): Promise<SendResult> {
  const buttons = params.buttons
    .slice(0, 3)
    .map((b) => ({ id: b.id.slice(0, 256), title: b.title.slice(0, 20) }));
  if (buttons.length === 0) {
    return sendWhatsappText({
      to: params.to,
      body: params.body,
      replyToMessageId: params.replyToMessageId,
      audience: params.audience,
    });
  }
  return postMessage({
    messaging_product: "whatsapp",
    to: params.to.replace(/^\+/, ""),
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: params.body.slice(0, 1024) },
      action: { buttons: buttons.map((b) => ({ type: "reply", reply: b })) },
    },
    ...(params.replyToMessageId
      ? { context: { message_id: params.replyToMessageId } }
      : {}),
  }, params.audience);
}

export type DownloadedMedia = { data: Buffer; mimeType?: string };

/**
 * Baixa mídia recebida: `GET /{mediaId}` devolve a URL temporária, que exige
 * o mesmo Bearer token.
 *
 * Devolve `null` quando não há env, falha HTTP ou a mídia passa de `maxBytes`
 * (evita buffer gigante vindo de um número já vinculado).
 */
export async function downloadWhatsappMedia(params: {
  mediaId: string;
  maxBytes?: number;
}): Promise<DownloadedMedia | null> {
  const creds = readCredentials();
  if (!creds.ok) return null;
  const maxBytes = params.maxBytes ?? 20 * 1024 * 1024;

  try {
    const metaRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(params.mediaId)}`,
      { headers: { Authorization: `Bearer ${creds.token}` } },
    );
    if (!metaRes.ok) return null;
    const meta = (await metaRes.json().catch(() => ({}))) as {
      url?: string;
      mime_type?: string;
      file_size?: number;
    };
    if (!meta.url) return null;
    if (typeof meta.file_size === "number" && meta.file_size > maxBytes) {
      return null;
    }

    const mediaRes = await fetch(meta.url, {
      headers: { Authorization: `Bearer ${creds.token}` },
    });
    if (!mediaRes.ok) return null;

    // Content-Length ausente é comum; o corte abaixo protege mesmo assim.
    const declared = Number(mediaRes.headers.get("content-length") ?? "0");
    if (declared > maxBytes) return null;

    const arrayBuffer = await mediaRes.arrayBuffer();
    if (arrayBuffer.byteLength > maxBytes) return null;

    return {
      data: Buffer.from(arrayBuffer),
      mimeType: meta.mime_type ?? mediaRes.headers.get("content-type") ?? undefined,
    };
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "whatsapp.media_download_failed",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return null;
  }
}

/**
 * Coordenadas do número Family/Pro na Cloud API (PR 5 separa os dois).
 * Por enquanto: um número só com `WHATSAPP_CLOUD_PHONE_NUMBER_ID`.
 */
export function resolveInboundPhoneNumberId(): string | undefined {
  return (
    process.env.WHATSAPP_FAMILY_PHONE_NUMBER_ID?.trim() ||
    process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim() ||
    undefined
  );
}
