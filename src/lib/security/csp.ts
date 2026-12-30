/**
 * Construtor central do Content-Security-Policy (LGPD art. 46 — medidas
 * técnicas de segurança). Mantido em módulo puro para ser testável e único
 * (next.config.ts e testes consomem a mesma fonte).
 *
 * Postura atual:
 *   - `script-src` NÃO inclui `'unsafe-eval'` em produção (só em dev, onde o
 *     React/Next usam `eval` para debugging). Stripe.js carrega via script
 *     externo permitido em `https://js.stripe.com`.
 *   - `'unsafe-inline'` em `script-src`/`style-src` permanece necessário para a
 *     hidratação do Next.js e para os scripts inline do tema (ver
 *     `ClinicalThemeBootstrap`) e JSON-LD. Migrar para nonce (`'strict-dynamic'`)
 *     forçaria todas as páginas a renderização dinâmica; está no roadmap
 *     (SECURITY.md §10) como passo seguinte, com feature flag.
 *   - `object-src 'none'`, `frame-ancestors 'none'` e `base-uri 'self'` fecham
 *     vetores clássicos de injeção.
 */

export type CspOptions = {
  isDev: boolean;
  /** Nonce de uso único (quando a migração para nonce for habilitada). */
  nonce?: string;
};

export const CSP_CONNECT_SRC = [
  "'self'",
  "https://*.supabase.co",
  "https://generativelanguage.googleapis.com",
  "https://api.consensus.app",
  "https://api.perplexity.ai",
  "https://eutils.ncbi.nlm.nih.gov",
  "https://vercel.live",
  "https://api.stripe.com",
  "https://m.stripe.com",
  "https://q.stripe.com",
  "https://*.sentry.io",
  "https://*.ingest.sentry.io",
  "https://*.ingest.us.sentry.io",
  "https://www.google-analytics.com",
  "https://analytics.google.com",
  "https://region1.google-analytics.com",
  "https://www.googletagmanager.com",
] as const;

export const CSP_SCRIPT_SRC_EXTERNAL = [
  "https://vercel.live",
  "https://js.stripe.com",
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
] as const;

export function buildContentSecurityPolicy(opts: CspOptions): string {
  const scriptParts = ["'self'"];
  if (opts.nonce) {
    scriptParts.push(`'nonce-${opts.nonce}'`, "'strict-dynamic'");
  } else {
    scriptParts.push("'unsafe-inline'");
  }
  if (opts.isDev) {
    scriptParts.push("'unsafe-eval'");
  } else {
    // Em produção sem nonce, Stripe.js ainda roda como script externo.
    scriptParts.push(...CSP_SCRIPT_SRC_EXTERNAL);
  }

  const styleParts = ["'self'", "'unsafe-inline'"];

  return [
    "default-src 'self'",
    `script-src ${scriptParts.join(" ")}`,
    `style-src ${styleParts.join(" ")}`,
    "img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com https://avatars.githubusercontent.com https://www.google-analytics.com https://www.googletagmanager.com",
    "font-src 'self' data:",
    `connect-src ${CSP_CONNECT_SRC.join(" ")}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'self' https://vercel.live https://js.stripe.com https://hooks.stripe.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com",
    "upgrade-insecure-requests",
  ].join("; ");
}
