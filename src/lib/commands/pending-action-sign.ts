import { createHmac, timingSafeEqual } from "node:crypto";

export function resolvePendingActionHmacSecret(): string {
  const fromEnv =
    process.env.PENDING_ACTION_HMAC_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "PENDING_ACTION_HMAC_SECRET ou AUTH_SECRET obrigatório em produção.",
    );
  }
  return "dev-only-pending-action-hmac";
}

export function signPendingActionPayload(parts: {
  nonce: string;
  subjectKey: string;
  intent: string;
  expiresAtIso: string;
}): string {
  const secret = resolvePendingActionHmacSecret();
  const body = `${parts.nonce}|${parts.subjectKey}|${parts.intent}|${parts.expiresAtIso}`;
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function pendingActionSignaturesMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
