import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verificação de assinatura do webhook Meta (`X-Hub-Signature-256`).
 * Formato: `sha256=<hex>` calculado sobre o corpo cru da request.
 */

export function computeWhatsAppSignature(
  rawBody: string,
  appSecret: string,
): string {
  return `sha256=${createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`;
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Compara a assinatura recebida com o HMAC esperado.
 * Sem `appSecret` configurado devolve `false` em produção e `true` fora dela
 * (para conseguir testar o webhook em dev sem credenciais da Meta).
 */
export function verifyWhatsAppSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  appSecret: string | undefined;
  nodeEnv?: string;
}): boolean {
  const { rawBody, signatureHeader, appSecret } = params;
  const env = params.nodeEnv ?? process.env.NODE_ENV;

  if (!appSecret) {
    return env !== "production";
  }
  if (!signatureHeader) return false;
  const expected = computeWhatsAppSignature(rawBody, appSecret);
  return safeEqualHex(signatureHeader.trim().toLowerCase(), expected);
}

/**
 * Verificação do handshake GET da Meta (`hub.verify_token`).
 * Comparação em tempo constante para não vazar prefixo do token.
 */
export function verifyWhatsAppChallenge(params: {
  mode: string | null;
  token: string | null;
  verifyToken: string | undefined;
}): boolean {
  if (params.mode !== "subscribe") return false;
  if (!params.verifyToken) return false;
  if (!params.token) return false;
  const expected = Buffer.from(params.verifyToken, "utf8");
  const received = Buffer.from(params.token, "utf8");
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

/** Normaliza telefone E.164 sem `+` (ex.: 5516999999999). */
export function normalizePhoneE164(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

/** Hash estável do telefone para ledger/logs (LGPD). */
export function hashPhone(phoneE164: string): string {
  return createHash("sha256").update(phoneE164, "utf8").digest("hex");
}
