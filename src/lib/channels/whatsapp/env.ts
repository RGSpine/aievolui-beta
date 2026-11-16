/**
 * Env vars do canal WhatsApp (Onda 2). Nenhuma com NEXT_PUBLIC_.
 *
 * Já existentes (outbound admin):
 * - WHATSAPP_CLOUD_ACCESS_TOKEN
 * - WHATSAPP_CLOUD_PHONE_NUMBER_ID
 *
 * Novas (webhook / vínculo):
 * - WHATSAPP_APP_SECRET — HMAC X-Hub-Signature-256
 * - WHATSAPP_VERIFY_TOKEN — challenge GET do webhook
 * - WHATSAPP_FAMILY_PHONE_NUMBER_ID — número Família (opcional, separado do Pro)
 * - WHATSAPP_PRO_PHONE_NUMBER_ID — número Pro (opcional)
 */
export const WHATSAPP_CHANNEL_ENV_KEYS = [
  "WHATSAPP_CLOUD_ACCESS_TOKEN",
  "WHATSAPP_CLOUD_PHONE_NUMBER_ID",
  "WHATSAPP_APP_SECRET",
  "WHATSAPP_VERIFY_TOKEN",
  "WHATSAPP_FAMILY_PHONE_NUMBER_ID",
  "WHATSAPP_PRO_PHONE_NUMBER_ID",
] as const;

export type WhatsAppChannelEnvKey = (typeof WHATSAPP_CHANNEL_ENV_KEYS)[number];

export function readWhatsAppChannelEnv(): Record<
  WhatsAppChannelEnvKey,
  string | undefined
> {
  const out = {} as Record<WhatsAppChannelEnvKey, string | undefined>;
  for (const key of WHATSAPP_CHANNEL_ENV_KEYS) {
    out[key] = process.env[key]?.trim() || undefined;
  }
  return out;
}
