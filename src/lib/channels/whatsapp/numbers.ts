import { normalizePhoneE164 } from "@/lib/channels/whatsapp/signature";

/**
 * Separação dos números Família (B2C) e Pro (B2B) — Onda 2, PR 5.
 *
 * Motivo de produto: o mesmo assistente atende dois públicos com tons e
 * escopos diferentes. Um número só significa que o médico e o paciente
 * aparecem no mesmo contato, o que confunde e mistura o histórico.
 *
 * Motivo técnico: cada número tem seu `phone_number_id` na Cloud API.
 * Responder pelo número errado funciona (a Meta entrega), mas o cliente
 * recebe de um contato que não reconhece — e pode denunciar como spam.
 */

export type WhatsappAudience = "family" | "pro";

export type WhatsappNumberConfig = {
  audience: WhatsappAudience;
  phoneNumberId: string;
};

/**
 * Números configurados. `WHATSAPP_CLOUD_PHONE_NUMBER_ID` é o fallback legado
 * (enquanto a Meta só tinha um número): é tratado como Família, que é o
 * público principal do canal.
 */
export function listWhatsappNumbers(): WhatsappNumberConfig[] {
  const out: WhatsappNumberConfig[] = [];
  const family =
    process.env.WHATSAPP_FAMILY_PHONE_NUMBER_ID?.trim() ||
    process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();
  const pro = process.env.WHATSAPP_PRO_PHONE_NUMBER_ID?.trim();

  if (family) out.push({ audience: "family", phoneNumberId: family });
  if (pro && pro !== family) out.push({ audience: "pro", phoneNumberId: pro });
  return out;
}

/** Descobre o público pelo `phone_number_id` que chegou no webhook. */
export function resolveAudienceForNumber(
  phoneNumberId: string | null | undefined,
): WhatsappAudience | null {
  if (!phoneNumberId) return null;
  const id = phoneNumberId.trim();
  if (!id) return null;
  const match = listWhatsappNumbers().find((n) => n.phoneNumberId === id);
  return match?.audience ?? null;
}

/** `phone_number_id` do público, ou `undefined` quando não configurado. */
export function resolvePhoneNumberIdFor(
  audience: WhatsappAudience,
): string | undefined {
  const numbers = listWhatsappNumbers();
  const exact = numbers.find((n) => n.audience === audience);
  if (exact) return exact.phoneNumberId;
  // Fallback: se só existe um número, ele atende os dois públicos.
  return numbers[0]?.phoneNumberId;
}

/**
 * Público esperado pela identidade (papel na conta × público do número):
 * `family` → Família; `pro` → Pro.
 */
export function audienceForRole(role: "family" | "pro"): WhatsappAudience {
  return role === "pro" ? "pro" : "family";
}

/**
 * Verifica se o número que recebeu a mensagem combina com a identidade.
 * Divergência não bloqueia (a pessoa pode ter escrito para o número
 * "errado"), mas é registrada para resposta direcionada.
 */
export function audienceMismatch(params: {
  inboundPhoneNumberId: string | null | undefined;
  role: "family" | "pro";
}): { mismatch: boolean; inboundAudience: WhatsappAudience | null } {
  const inboundAudience = resolveAudienceForNumber(params.inboundPhoneNumberId);
  if (!inboundAudience) return { mismatch: false, inboundAudience: null };
  return {
    mismatch: inboundAudience !== audienceForRole(params.role),
    inboundAudience,
  };
}

/** Mensagem de redirecionamento quando o público não combina. */
export function buildAudienceRedirect(expected: WhatsappAudience): string {
  const label = expected === "pro" ? "profissional" : "paciente";
  const rawPhone = process.env.WHATSAPP_PUBLIC_NUMBER?.trim();
  const phone = normalizePhoneE164(rawPhone ?? "");
  const link = phone ? `https://wa.me/${phone}` : null;
  return `Este número é do canal ${label}. Para falar do outro perfil, use o número certo${link ? `: ${link}` : " no app"}.`;
}
