import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Token de convite familiar: 32 bytes aleatórios em base64url.
 * Só o hash SHA-256 vai ao banco (nunca o token em claro).
 */
export function generateProfileInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashProfileInviteToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

/**
 * Compara o token informado com o hash armazenado em tempo constante.
 * Retorna false para entradas vazias.
 */
export function profileInviteTokenMatches(
  token: string | null | undefined,
  storedHash: string | null | undefined,
): boolean {
  if (!token || !storedHash) return false;
  const computed = Buffer.from(hashProfileInviteToken(token), "hex");
  const stored = Buffer.from(storedHash, "hex");
  if (computed.length !== stored.length) return false;
  return timingSafeEqual(computed, stored);
}

export function normalizeEmail(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase() ?? "";
  return value.length > 0 ? value : null;
}
