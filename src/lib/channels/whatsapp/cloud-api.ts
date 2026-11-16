/**
 * Camada fina de HTTP sobre a Cloud API do WhatsApp.
 *
 * Não é usada pelo webhook de entrada. Serve o adaptador do PR 1 para
 * responder a mensagem e o helper de mídia (PR 4). Nunca chamada em testes
 * unitários — sem env, `sendWhatsappText` devolve `{ sent: false }`.
 */

export type SendResult =
  | { sent: true; messageId: string }
  | { sent: false; reason: string };

type CloudApiResponse = {
  messages?: Array<{ id?: string }>;
  error?: { message?: string; code?: number };
};

export async function sendWhatsappText(params: {
  to: string;
  body: string;
}): Promise<SendResult> {
  const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) {
    return { sent: false, reason: "Cloud API não configurada." };
  }

  const body = params.body.slice(0, 4096);
  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: params.to,
          type: "text",
          text: { preview_url: false, body },
        }),
      },
    );
    const json = (await res.json().catch(() => ({}))) as CloudApiResponse;
    if (!res.ok) {
      return {
        sent: false,
        reason: json.error?.message ?? `HTTP ${res.status}`,
      };
    }
    return { sent: true, messageId: json.messages?.[0]?.id ?? "" };
  } catch (err) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "Erro de rede.",
    };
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
