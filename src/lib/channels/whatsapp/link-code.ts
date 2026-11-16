import "server-only";
import { createHash, randomBytes } from "node:crypto";

/**
 * Código de vínculo WhatsApp ↔ conta.
 *
 * Formato exibido: `ABCD-1234` (10 chars). Só o hash SHA-256 vai para o banco,
 * igual ao convite familiar. TTL curto (10 min) e uso único.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem I/O/0/1
const CODE_LENGTH = 8;
export const LINK_CODE_TTL_MS = 10 * 60 * 1000;

export function generateLinkCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export function normalizeLinkCode(raw: string): string | null {
  const clean = raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (clean.length !== CODE_LENGTH) return null;
  for (const ch of clean) {
    if (!ALPHABET.includes(ch)) return null;
  }
  return `${clean.slice(0, 4)}-${clean.slice(4)}`;
}

export function hashLinkCode(code: string): string {
  return createHash("sha256").update(`wa-link:${code}`, "utf8").digest("hex");
}
