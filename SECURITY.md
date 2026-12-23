# Security & Privacy — AI.Evolui

AI.Evolui handles sensitive health data under Brazil's **LGPD** (Lei Geral de Proteção de Dados). Security defaults are defensive by design.

## Reporting a vulnerability

Please do **not** open a public issue for security problems. Email `security@aievolui.com.br` (or the contact listed on the repository profile) with a description and reproduction steps. I aim to acknowledge reports within 48 hours.

## Controls currently in place

- **Least privilege:** `SUPABASE_SERVICE_ROLE_KEY` is server-only and never prefixed with `NEXT_PUBLIC_`; the browser client uses the anon key.
- **Server-side data access:** clinical queries go through authenticated Server Actions / API routes using Prisma — the clinical tables are not read through browser-side REST.
- **Input validation:** API routes that accept bodies/FormData validate with Zod before any logic; long user/AI text is sanitized before persistence.
- **Route protection:** `middleware.ts` re-exports `proxy.ts`; `/dashboard/*` and `/admin/*` require an authenticated session.
- **Security headers:** CSP (no `*` wildcards), HSTS, `X-Frame-Options`, `object-src 'none'`, `upgrade-insecure-requests` are configured in `next.config.ts`.
- **Rate limiting:** edge rate limit via Upstash/KV (`@upstash/ratelimit`), fail-closed for auth and AI in production; per-request AI limits (15/min, 60/h by default) plus per-plan token budgets that are hard-enforced in production by default (`AI_TOKEN_BUDGET_HARD=0` opts out).
- **Database:** Row-Level Security (RLS) policies on Supabase tables, with reviews and remediation scripts tracked in [`docs/`](./docs) (`RLS-REVIEW*.md`, `RLS-TENANT-POLICIES.md`, `audit-rls.sql`).
- **AI safety:** prominent emergency protocols return a fixed canonical reply with zero LLM calls; PII (CPF, phone, email, name pairs) is stripped from queries sent to external evidence providers (PubMed / Perplexity); clinical terms not supported by the source are flagged by a deterministic grounding check.
- **Secrets:** `.env` is git-ignored; secrets are set in Vercel/Supabase environment variables only.

## Detailed documentation

- [Security & scalability roadmap](./docs/SECURITY-AND-SCALABILITY-ROADMAP.md)
- [RLS review](./docs/RLS-REVIEW.md) · [RLS tenant policies](./docs/RLS-TENANT-POLICIES.md) · [RLS assessment](./docs/SECURITY-ASSESSMENT-RLS.md)
- [Rate-limit roadmap](./docs/SECURITY-RATE-LIMIT-ROADMAP.md) · [AI billing rate limit](./docs/AI-BILLING-RATE-LIMIT.md)
- [LGPD compliance harness](./docs/LGPD-HARNESS-CONFORMIDADE.md) · [B2C consent](./docs/CONSENTIMENTO-B2C.md)
- [Incident response](./docs/INCIDENT-RESPONSE.md)
