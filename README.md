# AI.Evolui — AI copilot for healthcare professionals and patients in Brazil

> [Read this in Portuguese (pt-BR)](./README.pt-BR.md)

AI.Evolui turns consultation audio and clinical notes into structured documentation, and gives patients a private health map — without the copy-paste and paperwork.

<!-- Demo link — replace with the real URL when ready -->
**Live demo:** [https://www.aievolui.com.br](https://www.aievolui.com.br) *(demo account on request)*

## Screenshots

> _Replace the placeholders below with real captures (PNG/GIF) in `docs/images/`._

| Dashboard (professional) | New evolution (audio → structured record) | Patient health map |
| --- | --- | --- |
| ![Dashboard](./docs/images/dashboard.png) | ![New evolution](./docs/images/new-evolution.gif) | ![Patient health map](./docs/images/mapa-saude.png) |

---

## The problem

I worked for seven years as a physiotherapist, and the biggest time sink was never the patient — it was the paperwork after them. Dictating or typing an evolution, rewriting it into a document, and then answering "how did I sleep last week?" without a clean record in front of us. Brazil's clinical routine turns that into hours of unpaid admin work and fragmented history, and patients leave with a PDF they can't read.

## What it does

**For professionals (B2B dashboard)**
- Record a consultation (audio up to the plan limit) or paste notes → get a structured clinical evolution (`queixa`, `diagnóstico`, `conduta`) with a deterministic grounding check that flags clinical terms not supported by the source.
- AI-generated documents (PDF) from the same evolution, linked to the patient's exam/document folder.
- Search the patient's history across structured, lexical, and semantic (pgvector) signals, and ask clinical questions backed by real literature (PubMed + Perplexity) with citations.
- Agenda, patients, finance/daily suite, and a WhatsApp channel on the same backend.

**For patients ("Mapa de Saúde" / B2C)**
- Personal health timeline: journal entries (text or voice), daily check-ins, and recorded consultations.
- A chat to ask questions about their own data, answered with fixed-window context and a deterministic emergency protocol (no LLM on emergency red flags).
- Consent and data-subject flows built in, aligned with Brazil's LGPD.

## Architecture

All AI runs server-side (Next.js 16 App Router, Server Actions + API routes). Google Gemini is the primary LLM (two tiers: fast and advanced), with DeepSeek as a text-only fallback. A zero-LLM risk classifier (`R0/R1/R2`) routes every message; clinical text is wrapped by a deterministic anti-hallucination harness. History retrieval is hybrid (structured + lexical + pgvector), and scientific evidence comes from PubMed E-utilities + Perplexity Sonar. Redis-backed rate limiting and token budgets guard the AI paths.

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) (and [pt-BR](./docs/ARCHITECTURE.pt-BR.md) for the full breakdown).

```mermaid
flowchart LR
  subgraph Client["Browser / Mobile (Next.js + Expo)"]
    PRO_UI["Professional UI\n(dashboard, new-evolution, clinical-chat)"]
    B2C_UI["Patient UI\n(Mapa de Saúde, chat, journal)"]
  end

  subgraph Edge["Edge (proxy.ts → edge-ratelimit.ts)"]
    RL["Upstash/KV rate limit\n(fail-closed for auth/AI in prod)"]
  end

  subgraph Server["Next.js server (Server Actions + API routes)"]
    ORCH["AI Orchestrator\nR0/R1/R2 classifier · model routing · token budget"]
    HARNESS["Clinical harness\nstrict prompt · Zod · grounding audit · LGPD"]
    RAG["History retrieval (T3.5)\nstructured + lexical + pgvector"]
    EV["Evidence pipeline\nPubMed + Perplexity"]
  end

  subgraph Providers["External providers"]
    GEM["Google Gemini API"]
    DS["DeepSeek API (text fallback)"]
    STT["Optional STT\n(Deepgram / OpenAI Whisper)"]
    EVID["PubMed E-utilities\nPerplexity Sonar"]
  end

  PRO_UI & B2C_UI --> RL --> Server
  ORCH --> HARNESS
  HARNESS --> GEM & DS & STT
  RAG --> HARNESS
  EV --> EVID
```

## Tech stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Data:** PostgreSQL (Supabase) + Prisma, pgvector (512-dim HNSW)
- **AI:** Google Gemini (`@google/genai`), DeepSeek fallback, optional diarization STT
- **Auth & storage:** Supabase Auth/Storage (hybrid NextAuth v5 session)
- **Infra:** Vercel (crons), Upstash/Vercel KV (rate limit + budget), Stripe, Sentry
- **Mobile:** Expo (in `apps/mobile`)

## Security & privacy

This is clinical data under Brazil's LGPD, so the defaults are defensive: server-only Prisma queries behind authenticated Server Actions/API routes, Zod validation on every input route, text sanitization, RLS on Supabase tables, edge rate limiting (fail-closed for auth/AI in production), hard token budgets in production, and PII scrubbed from external evidence queries. Secrets are server-only and never prefixed with `NEXT_PUBLIC_`.

See [SECURITY.md](./SECURITY.md) for the disclosure policy and control summary, the [LGPD compliance harness](./docs/LGPD-HARNESS-CONFORMIDADE.md), and the RLS/security docs in [`docs/`](./docs).

## Running locally

**Requirements:** Node.js **22** (the project pins `>=22` in `package.json`, `.nvmrc`, and CI), npm, PostgreSQL (local or Supabase).

```bash
# 1. Install dependencies
npm install

# 2. Configure environment — copy .env.example to .env and fill in values:
cp .env.example .env
#    Minimum: DATABASE_URL, DIRECT_URL, SUPABASE_URL, SUPABASE_ANON_KEY,
#    SUPABASE_SERVICE_ROLE_KEY, AUTH_SECRET, GEMINI_API_KEY
#    (.env.example lists every supported variable — names only, no secrets)

# 3. Apply database migrations and generate the Prisma client
npx prisma generate
npx prisma migrate deploy
#    Also apply the versioned Storage bucket SQL (private bucket + deny-all):
#    docs/supabase/patient-exams-private.sql and docs/supabase/evolutions-private.sql

# 4. Run the dev server (uses webpack to match production build)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> Node 22 is aligned across `.nvmrc` (`22`), `package.json#engines` (`>=22`) and CI (`node-version: 22`). The helper `scripts/with-nvm-node.sh` auto-loads nvm for `dev`/`build`/`start`/`lint`. If you see a Node 18 error at startup, check `node -v` and `which node` — the system Node may be shadowing nvm.

**Useful checks:** `npm run typecheck`, `npm run lint:changed` (CI lints changed files only — the repo has a pre-existing lint baseline), `npm run eval:ai` (offline evaluation harness, 8 golden cases). See [docs/CI-GATES.md](./docs/CI-GATES.md).

## Status & traction

> _Placeholder — fill with real numbers before sharing._
>
> - **Beta** — `X` professionals onboarded, `Y` consultations/evolutions generated
> - `Z` patient health maps created
> - Running in production at [aievolui.com.br](https://www.aievolui.com.br)

No vanity metrics here: only numbers I can back up.

## About the author

> _Placeholder — fill in 2 lines._
>
> I'm `[Name]`, a physiotherapist turned software engineer ([GitHub](https://github.com/RGSpine) · [LinkedIn](https://linkedin.com/in/…)). I build AI products for healthcare — starting from 7 years in clinical practice and now shipping end-to-end systems in TypeScript, Next.js, and LLM pipelines.
