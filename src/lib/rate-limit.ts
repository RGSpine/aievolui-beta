/**
 * Rate Limiter em memória para proteção de API routes.
 * Em ambientes serverless (ex.: Vercel) o Map não é partilhado entre instâncias:
 * o limite é “melhor que nada” por instância; para produção exigente use Redis/Upstash.
 */

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();
let lastCleanup = Date.now();

function cleanupExpired() {
  const now = Date.now();
  if (now - lastCleanup < 60000) return;
  lastCleanup = now;
  const entries = Array.from(rateLimitStore.entries());
  for (const [key, entry] of entries) {
    if (now > entry.resetTime) rateLimitStore.delete(key);
  }
}

export interface RateLimitConfig {
  maxRequests: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetIn: number;
}

export function checkRateLimit(
  identifier: string,
  config: RateLimitConfig
): RateLimitResult {
  cleanupExpired();
  const now = Date.now();
  const windowMs = config.windowSeconds * 1000;
  const entry = rateLimitStore.get(identifier);

  if (!entry || now > entry.resetTime) {
    rateLimitStore.set(identifier, { count: 1, resetTime: now + windowMs });
    return { allowed: true, remaining: config.maxRequests - 1, resetIn: config.windowSeconds };
  }

  entry.count++;
  const resetIn = Math.ceil((entry.resetTime - now) / 1000);

  if (entry.count > config.maxRequests) {
    return { allowed: false, remaining: 0, resetIn };
  }

  return {
    allowed: true,
    remaining: config.maxRequests - entry.count,
    resetIn,
  };
}

export const LOGIN_RATE_LIMIT: RateLimitConfig = { maxRequests: 5, windowSeconds: 60 };
export const SIGNUP_RATE_LIMIT: RateLimitConfig = { maxRequests: 3, windowSeconds: 3600 };
export const AI_GENERATION_RATE_LIMIT: RateLimitConfig = { maxRequests: 10, windowSeconds: 60 };

/** Geração de documentos clínicos (PDF por IA) — por utilizador. */
export const DOCUMENT_GENERATION_RATE_LIMIT: RateLimitConfig = {
  maxRequests: 8,
  windowSeconds: 60,
};

/** GET /api/document-share — por IP (mitigação em serverless sem Redis). */
export const DOCUMENT_SHARE_REDIRECT_RATE_LIMIT: RateLimitConfig = {
  maxRequests: 45,
  windowSeconds: 60,
};

/** Upload / remoção da logo no perfil — por utilizador. */
export const PROFILE_LOGO_RATE_LIMIT: RateLimitConfig = {
  maxRequests: 15,
  windowSeconds: 3600,
};
