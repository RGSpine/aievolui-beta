# AI Architecture — AI.Evolui

> Scope: this document describes **only what exists in the code**. Where a capability is absent, it is stated explicitly. File paths are relative to the repository root; all claims can be traced to the referenced sources.

## 1. Overview

AI.Evolui is a Next.js 16 (App Router) application for clinical documentation and patient care with two AI surfaces: a professional workflow (B2B) that turns a consultation audio or written text into a structured clinical evolution and generated documents, and a patient workflow (B2C, "Mapa de Saúde") that ingests recorded consultations, written/spoken reports and questions. All generative work runs server-side through Server Actions and API routes, using **Google Gemini** as the primary LLM (two model tiers: `gemini-3.8-flash` for "advanced" tasks and `gemini-3.5-flash-lite` for fast/cheap tasks, configurable via `GEMINI_MODEL` / `GEMINI_FAST_MODEL`), **DeepSeek** (`deepseek-v4-flash` by default) as a text-only fallback when Gemini fails, and optionally an acoustic diarization STT (Deepgram or OpenAI Whisper, off by default). Clinical text generation is wrapped by a deterministic anti-hallucination layer (`src/lib/clinical-harness.ts`), orchestrated by a zero-LLM risk classifier (`R0/R1/R2`) and per-tier context budget, with Redis-backed rate limiting and token budgets. Retrieval is **hybrid, not a full RAG**: patient history is retrieved through structured (JSON domain) + lexical + pgvector semantic signals, but pgvector only holds `HealthJournalEntry` vectors (one column, HNSW index, 512 dims) and **no embedding is written on the request path** — vectors exist only after running the backfill script. Scientific evidence is real but bounded: PubMed E-utilities, Perplexity Sonar and Consensus (optional) behind a monthly quota; there is **no Cochrane integration and no "scientific evidence sieve" component** in the code.

## 2. Diagrams

### 2.1 General architecture

```mermaid
flowchart LR
  subgraph Client["Browser / Mobile (Next.js + Expo app)"]
    PRO_UI["Professional UI\n(dashboard, new-evolution, clinical-chat, documents)"]
    B2C_UI["Patient UI\n(Mapa de Saúde, chat, journal)"]
  end

  subgraph Edge["Edge (proxy.ts -> edge-ratelimit.ts)"]
    RL_EDGE["Upstash/KV rate limit\n(fail-closed for auth/AI in prod)"]
  end

  subgraph Server["Next.js server (Server Actions + API routes, maxDuration up to 300s)"]
    ACTIONS["Server Actions\nai.ts, patient.ts, generated-documents.ts,\nb2c-health.ts, clinical-chat.ts"]
    API["API routes\n/api/evolution, /api/clinical-chat,\n/api/b2c/*, /api/v1/*"]
    ORCH["AI Orchestrator\nclassifyProOrchestratorRisk / classifyB2cOrchestratorRisk\nmodel-route, token-budget"]
    HARNESS["Clinical harness\nstrict prompt policy, Zod, grounding audit,\nLGPD minimization"]
    RAG["History retrieval (T3.5)\nstructured + lexical + pgvector"]
    EV["Evidence pipeline\nPubMed / Perplexity / Consensus"]
  end

  subgraph Providers["External providers"]
    GEM["Google Gemini API\ngemini-3.8-flash / gemini-3.5-flash-lite"]
    DS["DeepSeek API\ndeepseek-v4-flash (text fallback)"]
    STT["Optional diarization STT\nDeepgram nova-2 / OpenAI whisper-1"]
    EVID["PubMed E-utilities\nPerplexity Sonar\nConsensus API (optional)"]
  end

  subgraph Data["Persistence"]
    PG[("PostgreSQL (Prisma)\nPatient, Evolution, PatientExam,\nClinicalSummary, HealthJournalEntry,\nPatientChatMessage, ...")]
    PGV[("pgvector column\nHealthJournalEntry.embedding vector(512)\nHNSW cosine index")]
    SB[("Supabase Storage\npatient-exams bucket (private, signed URLs)")]
    REDIS[("Upstash/Vercel KV Redis\nrate limits, token budget, semantic cache")]
  end

  PRO_UI --> RL_EDGE
  B2C_UI --> RL_EDGE
  RL_EDGE --> ACTIONS
  RL_EDGE --> API
  ACTIONS --> ORCH
  API --> ORCH
  ORCH --> HARNESS
  HARNESS --> GEM
  HARNESS --> DS
  ACTIONS --> STT
  ORCH --> EV --> EVID
  ORCH --> RAG --> PGV
  RAG --> PG
  GEM --> PG
  DS --> PG
  ACTIONS --> PG
  ACTIONS --> SB
  ORCH --> REDIS
```

Note: the diagrams describe flow, not call frequency. Not every component is used in every request-path (e.g., the pgvector column is not populated on write — see §2.3 and §5).

### 2.2 Professional flow: audio → structured document

```mermaid
sequenceDiagram
  autonumber
  participant U as Professional (browser)
  participant R as /api/evolution or runEvolutionFromPayload
  participant H as evolution-hybrid.ts
  participant G as ai.ts::generateEvolution
  participant M as Gemini multimodal (audio)
  participant T as Gemini Flash (2-phase transcribe)
  participant D as DeepSeek (text fallback)
  participant HC as clinical-harness.ts
  participant DB as Prisma/Postgres
  participant S as Supabase Storage

  U->>R: audio (base64 or storage path) + audioDurationSec (+ optional exam files)
  R->>R: enforceAiBillingRateLimit (min/hour, Redis)
  R->>H: shouldUseAsyncAudioMode? (>=180s or >=4MB -> 202 + jobId + worker)
  H->>G: generateEvolution(audio, examFiles, existingContent,...)
  G->>G: rate limit + plan gate (exam image analysis: PREMIUM+ via canAnalyzeImages; save enforces maxEvolutions)
  alt audio < 4 min / short
    G->>M: single call: prompt (transcricaoLiteral anti-hallucination anchor) + audio (+ files)
    M-->>G: JSON { transcricaoLiteral, technicalTranscription, queixa, diagnostico, conduta, artefacts... }
  else audio >= 4 min OR overload/timeout OR invalid JSON
    G->>T: Phase 1: transcribe audio (getAudioMultimodalModelIds: fast first)
    T-->>G: literal transcript text
    G->>G: Phase 2: build JSON prompt with transcript (+ file parts)
    G->>D: if text-only parts and DEEPSEEK configured -> JSON via DeepSeek
    D-->>G: JSON text (fallback: Gemini multimodal chain)
  end
  G->>HC: normalize nulls/placeholders + auditClinicalFields (collapse invented acronyms, flag ungrounded terms) + weakSentenceWarnings
  HC-->>G: grounded fields + groundingWarnings
  G->>G: parseAndSanitizeEvolutionArtifacts (professionalActions, patientHandout, medications, commercialCarePlan)
  G-->>U: ExtractedPatientData (draft, not persisted)
  U->>DB: saveEvolution(payload) -> Evolution row (content, tags, artifacts)
  U->>S: generated documents uploaded to patient-exams bucket (source=AI_GENERATED)
  U->>DB: PatientExam row (aiSummary, storagePath)
```

Key prompt rules in `generateEvolution` (`src/app/actions/ai.ts`): strict extraction policy (`CLINICAL_STRICT_EXTRACTION_POLICY`), CID-10 only for conditions named by the professional, no expansion of acronyms not spoken, mandatory `termosLiterais` list, and a veterinary-vs-human safeguard. Model IDs are centralised in `src/lib/gemini.ts` (deprecated IDs are rejected even from env, logged, and replaced).

### 2.3 Patient flow: consultation recording, reports and questions (RAG details)

```mermaid
sequenceDiagram
  autonumber
  participant P as Patient (B2C UI / API)
  participant IN as /api/b2c/health-intake (+ chunk)
  participant TR as patient-transcribe-chunks.ts
  participant DG as Optional Deepgram/OpenAI (diarization)
  participant GM as Gemini Flash
  participant G2 as Gemini Flash (intake structuring)
  participant DB as Prisma/Postgres
  participant CH as /api/b2c/health-chat
  participant RT as history-retrieval-query.ts (T3.5)
  participant EMB as Gemini gemini-embedding-001 (512d)
  participant PG as pgvector (HealthJournalEntry.embedding)

  P->>IN: consultation audio (up to 25MB / 40min) + optional exam images
  IN->>TR: transcribeLongConsultation(buffer, durationSec, expectedSpeakers)
  alt STT_DIARIZATION_* configured
    TR->>DG: POST audio -> diarized segments (speaker_00..)
    DG-->>TR: segments -> turns [P:]/[A:] (heuristic speaker map, confidence low/high)
  else default
    TR->>TR: planAudioWindowsWithProbe (2MB windows, up to 16, 3s overlap)
    TR->>GM: transcribe each window (max 2 concurrent), turns [P:]/[A:]/[?:]
    GM-->>TR: literal text windows -> consolidateWindowRoles -> diarizeTranscript
  end
  TR-->>IN: literal transcript (with [P:]/[A:]/[?:], failed windows marked)
  IN->>G2: structured intake prompt (strict patient policy + care context + speaker rules)
  G2-->>IN: JSON { translatedExplanation, professionalName, specialty, recommendations, attentionPoints, orientations, panoramaSnippet, tasks, references }
  IN->>IN: groundPatientIntake (drop ungrounded bullets/tasks/snippet)
  IN->>DB: ClinicalSummary.create(originalText, translatedExplanation, structured, tasks)
  IN->>DB: update HealthProfile.healthPanorama (merge)
  IN-)IN: runPatientHealthManager (Flash + DeepSeek, async memory update)

  P->>CH: question (text or audio -> transcribePatientMedia)
  CH->>CH: classifyB2cOrchestratorRisk (R0/R1/R2) + semantic cache (trigram, FAQ only)
  CH->>DB: buildHealthContextBlock (summaries, tasks, journal, daily check-ins, timeline, baseline)
  CH->>RT: only if retrieval intent (period/trend/domain/history words)
  RT->>DB: wave 1: journal by domain (JSONB) + recent; wave 2: recent journals + ClinicalSummary
  RT->>EMB: embedQuery(question) [only if GEMINI_API_KEY]
  EMB-->>RT: 512d L2-normalized vector (or null on failure)
  RT->>PG: SELECT ... WHERE health_profile_id=$1 AND embedding IS NOT NULL ORDER BY embedding <=> $2 LIMIT k
  PG-->>RT: k journal candidates (HNSW cosine)
  RT->>RT: scoreCandidates (structured 1.0 + lexical 0.8 + vector 0.9 + recency 0.15, threshold 0.3) -> topK 8, maxChars 3500
  CH->>GM: Flash reply prompt (memory + T3.5 block + optional evidence + safety block)
  GM-->>CH: answer
  CH->>DB: PatientHealthChatMessage.create + prune (CHAT_STORED_MESSAGES_MAX=100)
```

**What is actually a "RAG" here (and what is not):**
- **Yes, there is retrieval-augmented generation, but only for the professional clinical chat (Ester) and only in a narrow sense.** `history-retrieval-query.ts` retrieves older patient history that doesn't fit in the prompt's fixed windows, and injects it as tier `T3.5_retrieval` only when `shouldRetrieveHistory()` detects a retrieval intent (explicit year/period, trend word, history word, or domain keyword). The patient chat (`health-chat.ts`) does **not** call this retrieval — it uses a rolling memory dump (`ClinicalSummary`, `HealthJournalEntry`, check-ins, baseline).
- **Embedding model:** `gemini-embedding-001` via REST `batchEmbedContents`, `outputDimensionality=512` (Matryoshka), task types `RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY`, L2-normalized in code (`src/lib/clinical-chat/embeddings.ts`). Batches of 32, 12s timeout, returns `null` on error (graceful degradation).
- **Where embeddings live:** a PostgreSQL `vector(512)` column `HealthJournalEntry.embedding` (Prisma `Unsupported("vector(512)")`) with an HNSW **cosine** index (`vector_cosine_ops`), created by migration `20261118200000_journal_entry_embedding` (requires `CREATE EXTENSION vector`). There is also a reader for consultation embeddings at `ClinicalSummary.structured.embedding`, but **nothing writes it** — that path is currently dormant.
- **How the search works:** `topK` default 8 (clamped 1..20), `scanLimit` 120 (clamped 20..400) per wave, `maxChars` 3500 (clamped 500..8000), score threshold 0.3. `scoreCandidates` combines structured domain match (weight 1.0), lexical token coverage (0.8), vector cosine similarity (0.9) and a recency tie-breaker (0.15, half-life 180 days). Filters: `healthProfileId` (patient scope) + date window (`sinceMonths`) for the SQL/Prisma waves; the vector query is scoped to `health_profile_id` (patient filter **is** applied) and has no date floor.
- **Critical gap:** the vector column is only populated by the manual script `scripts/backfill-journal-embeddings.ts` (`npm run backfill:journal-embeddings`). No `embedDocuments` call exists in the request path (`src/app/**` has zero matches for embeddings; the journal creation action does not embed). Until the backfill runs, the vector wave returns nothing and the retrieval is structured + lexical only.

## 3. Stack table

| Layer | Technology | Why (as implemented) |
|---|---|---|
| Framework | Next.js 16.2 (App Router), React 19.2, TypeScript 5 | Server Actions + route handlers keep clinical logic and API keys server-side; `maxDuration` per route up to 300 s. |
| Primary LLM | Google Gemini via `@google/generative-ai` 0.24 (v1beta): `gemini-3.8-flash` (advanced) and `gemini-3.5-flash-lite` (fast) | Single provider for text, multimodal audio/PDF/image and embeddings; model IDs centralised in `src/lib/gemini.ts`, deprecated IDs rejected. |
| Fallback LLM | DeepSeek `deepseek-v4-flash` (OpenAI-compatible) | Text-only fallback when Gemini fails (structured evolution phase 2, revision, health manager refine); no native audio. |
| Optional STT | Deepgram `nova-2` or OpenAI `whisper-1` (diarization), off by default | Acoustic speaker separation (`SPEAKER_xx`) reduces "doctor's orientation attributed to patient" errors; code still maps speakers to roles by linguistic heuristic. |
| Embeddings / vector | `gemini-embedding-001` (512 dims, L2-normalized) + pgvector `vector(512)` + HNSW cosine index | No new secret/provider (uses `GEMINI_API_KEY`), 6× smaller vectors than native 3072; retrieval degrades to lexical when unavailable. |
| Evidence | PubMed E-utilities (esearch+esummary), Perplexity Sonar (`sonar`), Consensus `/v1/quick_search` (optional) | Real external sources with citations (`[1]..[n]`), cached 7 days in memory; mode via `CLINICAL_CHAT_EVIDENCE_PROVIDER` (default `both`; `.env` sets `hybrid`). |
| Orchestration | Zero-LLM regex classifiers `R0/R1/R2` (`pro-risk.ts`, `orchestrator-risk.ts`), model route selection, token budget | Deterministic cost/risk routing before any LLM call; emergency patterns short-circuit to fixed responses. |
| Guardrails | `CLINICAL_STRICT_EXTRACTION_POLICY`, `clinical-harness.ts` grounding audit, Zod schemas, `sanitizeText` (DOMPurify), deterministic red-flag detector + report comparison | Prompt-level rules plus post-LLM deterministic checks; clinical safety decisions never depend on model temperature. |
| Persistence | PostgreSQL via Prisma 6 (Supabase pooler), Supabase Storage private bucket `patient-exams` (signed URLs) | Single source of truth for clinical data; storage returns short-lived signed URLs (LGPD art. 46). |
| Cache / limits | Upstash / Vercel KV Redis (`@upstash/ratelimit`), in-memory fallback | Distributed rate limits, daily token budget, trigram "semantic" cache for product FAQ. |
| Auth / multi-tenant | Supabase Auth; `Patient.userId` tenant filter + Intra User profile scope (ADMIN/MEMBER) | Every query scoped by `userId`; missing active profile is fail-closed (`EMPTY_PATIENT_SCOPE`). |
| Observability | Structured `logger` (`ai_usage` events), Sentry | Token usage and model actually used are logged; no PII in payloads. |

## 4. Design decisions & trade-offs

1. **Two-tier Gemini routing with a DeepSeek text fallback instead of a single "best" model.** `GEMINI_FAST_MODEL` handles transcription, revision and B2C intake; `GEMINI_MODEL` handles structured clinical drafting and chat answers. *Why:* audio and long context are the highest cost per request; the 2-phase pipeline (Flash transcribes → text-only structuring) aligns with the orchestrator rule "no raw audio on the advanced route" (`assertNoRawAudioOnAdvancedRoute`). *Trade-off:* the "advanced" route is no longer a heavier Pro-class model — since the Dec 2026 migration `GEMINI_MODEL` is `gemini-3.8-flash` — and DeepSeek is only available for text parts, so multimodal fallback stays on Gemini's model chain.

2. **Deterministic-first clinical safety (zero-LLM) layered on prompt policy.** Risk classification (`R0/R1/R2`), red-flag detection, report-vs-baseline comparison, source weighting and grounding audits are all pure functions tested without an LLM; the prompt only instructs the model to respect them. *Why:* a rule that prevents misclassifying a symptom cannot depend on model temperature; it is auditable and cheap. *Trade-off:* two safety systems can drift (see §6: `PRO_EMERGENCY_HINT` prepended to the system instruction while `routeFor("R2")` says `zero_llm`, but the chat still runs the Flash model), and regex lists have recall limits by design (documented in `HIERARQUIA-FONTE-E-RED-FLAG.md`).

3. **Single prompt with a literal-transcription anchor, falling back to 2 phases for long/failing audio.** For short audio, the model is asked to first fill `transcricaoLiteral` (word-for-word) and only then write the structured fields from it — the server uses that literal text as the grounding source for deterministic checks. *Why:* one call is faster and keeps the audio context; the anchor gives the harness a real source to audit against. *Trade-off:* one large JSON response with `maxOutputTokens` 12,288 can truncate; the code handles that by retrying via the 2-phase pipeline (and trading an extra transcription call for robustness).

4. **Hybrid retrieval (structured + lexical + pgvector) with graceful degradation, rather than a vector-only store.** Domain JSONB filters and lexical token coverage work with zero extra cost; pgvector is additive and optional. *Why:* measure-type questions ("water, Bristol, sleep") are best answered by structured filters, and lexical handles plain symptoms without embeddings; the system keeps working if the `vector` extension or key is unavailable. *Trade-off:* the semantic signal is only as good as the backfill (currently manual), and the vector query bypasses the date window (no `since` filter) to reach old entries — so recency is only a scoring weight.

5. **An "oracle" cost profile: per-request rate limits out of the box, token budget soft by default.** `enforceAiBillingRateLimit` caps 15/min and 60/h per user and IP; `checkAiTokenBudget` applies daily plan limits (Básico 80k, Profissional 250k, Premium 800k tokens) via Redis but only blocks when `AI_TOKEN_BUDGET_HARD=1`. *Why:* request caps protect against burst abuse; token budgets are observable first and enforceable later without breaking users. *Trade-off:* without Redis the budget is fail-open (`allowed: true`), so in production the risk is a silent cost increase rather than an outage.

## 5. Known limitations & next steps

**Honest list of what is missing or weaker than expected:**

- **No RAG for the patient chat / no unified RAG.** `history-retrieval-query.ts` is only wired to the professional chat (`run-clinical-chat.ts`); the patient answer uses fixed windows (last 3–5 summaries, 20 journal entries, 14 check-ins). There is no document-level chunking, no reranker, no citation of the retrieved chunks beyond the `T3.5` block text.
- **Embeddings are not written on the request path.** Journal creation and intake never call `embedDocuments`; only `scripts/backfill-journal-embeddings.ts` populates `HealthJournalEntry.embedding`. `ClinicalSummary.structured.embedding` is read but never written. Until backfill is scheduled (cron/queue), the vector wave is dead weight.
- **No Cochrane API, no systematic "evidence sieve".** The evidence stack is PubMed E-utilities + Perplexity Sonar + optional Consensus; the "crivo" is a prompt-level strict-extraction policy + query anonymization + source weighting, not a separate screening pipeline. Prevalence of low-value sources is mitigated only by PubMed publication-type filters and `source-weights.ts` ranking.
- **Consensus is not configured** (`.env` has `# CONSENSUS_API_KEY=`), and the default `CLINICAL_CHAT_EVIDENCE_PROVIDER` is `both`; `.env` sets `hybrid`, which enables free PubMed. Quota: 40 evidence searches/month for professional chat; B2C has a hard-coded 40/month per profile.
- **R2 emergency path is not really zero-LLM in the chat.** `classifyProOrchestratorRisk` returns `route: "zero_llm"` for emergency intent, but `run-clinical-chat.ts` coerces `zero_llm` → `Modelo_Economico` and still calls Flash (only prepending `PRO_EMERGENCY_HINT`). B2C emergency packages are fixed replies.
- **Two-phase audio transcription is only used for long audio or fallback.** Short consultations are single-shot multimodal; a model failure falls back to the 2-phase path only on overload/timeout/invalid JSON/no transcription.
- **Audio size limits differ by surface and are enforced in different places.** The professional evolution route (`/api/evolution`) enforces a 40 MB file cap (`evolution-hybrid.ts`) and a 300 s `maxDuration`, but the plan audio cap (`maxAudioMinutes` 2/3/6 in `plan-limits.ts`) is only enforced in the professional audio routes that call `maxAudioSecondsFromLimit` (`clinical-chat`, `finance-agent`, `office-finance/extract`); the evolution generation path relies on the UI-provided `audioDurationSec` (used for the 180 s / 4 MB async-mode threshold) and on `saveEvolution` for `maxEvolutions`. B2C intake allows up to 40 min / 25 MB with windowed transcription.
- **Guardrails are prompt + deterministic heuristics, not classifiers.** Grounding audit collapses ungrounded acronym expansions and flags terms, but it does not block saving; warnings are returned to the user. Red-flag detection is a curated regex list (adult, musculoskeletal/post-op scope).
- **Rate limit/token budget fallbacks are fail-open without Redis** in Node (`checkAiTokenBudget` returns allowed), while the Edge rate limit is fail-closed only for auth/AI in production. In-memory rate limits are per-instance.
- **Model deprecations are a moving target.** The code rejects known deprecated Gemini IDs and logs `modelVersion`, but the model names in this document reflect the code's defaults (`gemini-3.8-flash` / `gemini-3.5-flash-lite`) as of the Dec 2026 migration.

**Next steps (candidates, in order of impact):**
1. Embed `HealthJournalEntry` on creation (or enqueue) and schedule the backfill; add the same for `ClinicalSummary` if semantic consultation retrieval is desired.
2. Wire the retrieval into the patient chat (or explicitly document it as professional-only), and add a date filter to the vector SQL wave to match the structured/lexical waves.
3. Decide and enforce the R2 emergency contract (fixed reply, no LLM) or remove `zero_llm` from the professional chat route.
4. Add an evaluation suite (golden cases per flow: grounding, red flags, evidence citations) to measure regressions when models/prompts change.
5. Make token budget hard by default per plan (or at least in production) and add Redis-failure alarms for the budget path.
6. Expose per-request model/usage in the UI or admin dashboard (the telemetry exists in logs only).

---

*This document reflects the repository state at the time of writing. Source of truth is the code; if this document and the code diverge, the code wins.*
