# AI pipeline — fragile, incomplete or over-promised parts

> Categorised audit based on the code (not on the product site). Each item states **what the code does**, **where**, **why it is fragile**, and **what the product likely promises**. Prioritised suggestion is at the top of each category.
>
> **Remediation status (Dec 2026):** items marked **✅ fixed** were addressed in the remediation pass described in `AI-REMEDIATION.md`. The current state is traced in `ARCHITECTURE.md` / `ARCHITECTURE.pt-BR.md`.

## 1. Retrieval / "RAG" — incomplete

| # | Finding | Evidence | Impact |
|---|---|---|---|
| 1.1 | ✅ **Fixed — embeddings are now written on the request path.** Journal creation/update (`addHealthJournalEntry`, `updateHealthJournalEntry`, `POST /api/b2c/health-journal`, `POST /api/v1/patient/journal-audio`, WhatsApp handlers) schedules `embedJournalEntryAndPersist` via `scheduleJournalEmbedding` (`after(...)` best-effort). A cron route `/api/cron/backfill-journal-embeddings` (daily, `CRON_SECRET`) backfills old rows. | `src/lib/b2c/journal-embedding.ts`, `src/app/api/cron/backfill-journal-embeddings/route.ts`, callers in `b2c-health.ts` / `health-journal/route.ts` / `journal-audio/route.ts` / `commands/handlers/b2c.ts`. | Vector wave now has data from new entries; historical data is covered by the daily cron (and manually via `npm run backfill:journal-embeddings`). |
| 1.2 | ✅ **Fixed — pgvector wave respects the date window.** `fetchVectorCandidates` now filters `AND "created_at" >= $4` using the same `since` derived from `sinceMonths` as the structured/lexical waves. | `src/lib/clinical-chat/history-retrieval-query.ts` (`fetchVectorCandidates`, `retrievePatientHistory`). | Vector search no longer pulls entries outside the requested period; recency remains a 0.15 weight. |
| 1.3 | **Retrieval is wired only to the professional chat (Ester) — B2C is deliberately fixed-window (option B).** The patient chat (`health-chat.ts`) never calls `history-retrieval-query.ts`; it uses fixed windows (last 3–5 summaries, 20 journal entries, 14 check-ins). Decision: keep B2C deterministic and cheap for now; documented in `ARCHITECTURE*.md` and product copy avoids "semantic search over your history". | `run-clinical-chat.ts` calls the retrieval; `health-chat.ts` does not. | Trade-off accepted: no unified RAG, no intent-gated B2C retrieval until a latency/cost budget exists. |
| 1.4 | **Dormant consultation-embeddings path.** `ClinicalSummary.structured.embedding` is read (`readConsultationEmbedding`) but no code writes it. | `src/lib/clinical-chat/history-retrieval-query.ts` (reader); no writer found. | If the product UI mentions "semantic search over consultations", it is not active. |
| 1.5 | **No chunking, no reranker, no citation of retrieved chunks** beyond the textual `T3.5` block. Retrieval is a single `scoreCandidates` heuristic (weights 1.0 / 0.8 / 0.9 / 0.15, threshold 0.3, topK 8, maxChars 3500). | `src/lib/clinical-chat/history-retrieval-query.ts`. | Retrieval quality is bounded by the JSON domain tags and token overlap; a long entry is truncated to 3500 chars. |
| 1.6 | **Embedding fail-open.** `embedDocuments`/`embedQuery` return `null` on API/network error and the vector wave silently disappears (no metric/alert besides a `logger.warn`). | `src/lib/clinical-chat/embeddings.ts`. | A Gemini embedding outage degrades quality invisibly. |

## 2. Evidence ("crivo de evidências") — real but narrower than implied

| # | Finding | Evidence |
|---|---|---|
| 2.1 | **There is no Cochrane API integration.** The active stack is **PubMed E-utilities + Perplexity Sonar** (confirmed); Consensus `/v1/quick_search` remains as an optional legacy connector. | `evidence-providers.ts`, `evidence-pubmed.ts`, `evidence-perplexity.ts`, `evidence-consensus.ts`; no "cochrane" match in `src/`. |
| 2.2 | **The "sieve" is prompt policy + query anonymization + source weighting**, not a separate screening pipeline: `CLINICAL_STRICT_EXTRACTION_POLICY` in the chat, `analyzeClinicalQuestion` builds ≤2 anonymized queries ("sem nome do paciente"), results are deduped and sorted by `source-weights.ts`. | `analyze-question.ts` (`buildAnonymizedCaseHint`), `evidence-providers.ts` (`MAX_CITATIONS_COLLECT=8`, `MIN_CITATIONS_BEFORE_FALLBACK=3`). |
| 2.3 | ✅ **Fixed — default evidence mode is now `hybrid` (PubMed + Perplexity).** `getEvidenceProviderMode()` defaults to `hybrid`; legacy `both` maps to `hybrid` when `CONSENSUS_API_KEY` is absent. | `src/lib/clinical-chat/evidence-providers.ts`. |
| 2.4 | ✅ **Fixed — quota is plan-aware in the professional chat**: Básico 20 / Profissional 40 / Premium 80 searches/month (`getClinicalChatEvidenceMonthlyLimit(plan, email, isInfluencer)`), env override preserved, owner/influencer unlimited. B2C still uses a flat per-profile limit. | `plan-limits.ts`, `evidence-quota.ts`, callers in `api/clinical-chat`, `api/v1/clinical-chat`, `actions/clinical-chat.ts`, `clinical-chat-api.ts`; B2C constant in `health-chat.ts`. |
| 2.5 | **PubMed filters are publication-type based** (`systematic review[pt]`, `meta-analysis[pt]`, `randomized controlled trial[pt]`, `guideline[pt]`) and evidence level ordering is lexical, not a validated GRADE score. | `evidence-pubmed.ts`, `source-weights.ts`. |
| 2.6 | ✅ **Fixed — server-side PII scrubber on evidence queries.** `stripPiiFromQuery` masks CPF, BR phone, e-mail and capitalized name pairs before any query leaves to Perplexity/PubMed. | `src/lib/clinical-chat/analyze-question.ts`. |

## 3. Guardrails — layered, but not what a marketing page may suggest

| # | Finding | Evidence |
|---|---|---|
| 3.1 | ✅ **Fixed — pro-chat R2 is now truly zero-LLM.** `run-clinical-chat.ts` short-circuits `decision.risk === "R2"` with `PRO_EMERGENCY_CANONICAL_REPLY` (`pipeline: "r2-canonical"`, no model, no evidence, no budget); classifier `route: "zero_llm"` and executor agree. B2C R2 remains fixed-reply. | `src/lib/clinical-chat/run-clinical-chat.ts`, `src/lib/ai-orchestrator/pro-risk.ts`; covered by `scripts/eval-ai.ts`. |
| 3.2 | ✅ **Fixed — grounding review gate on save.** `applyClinicalGroundingHarness` returns `requiresClinicalReview` when `diagnostico`/`conduta` contain ungrounded clinical terms; the Nova Evolução UI shows a review checkbox and passes `clinicalReviewAcknowledged`; `saveEvolution` refuses to save when `clinicalMeta.requiresClinicalReview` is set without acknowledgement, and stamps `clinicalReviewAcknowledged: "1"` on confirm. | `src/lib/clinical-harness.ts`, `src/app/actions/ai.ts`, `src/app/(b2b)/dashboard/new-evolution/page.tsx`, `src/app/actions/patient.ts`, `src/app/actions/generate.ts`. |
| 3.3 | **Red-flag detection is a curated regex list** (adult, musculoskeletal/post-op). Recall is by construction limited; the B2C and pro detectors are separate files with different coverage. | `src/lib/clinical-chat/red-flag-detector.ts`, `src/lib/b2c/assess-patient-report.ts`. |
| 3.4 | **R0 semantic cache is trigram-based**, labelled "semantic" but without embeddings (`similaridade local por trigramas, sem embedding pago`). | `src/lib/b2c/semantic-cache.ts`. |
| 3.5 | **Cross-patient guard is Prisma-scoped + `healthProfileId` on the vector SQL**, which is good, but the grounding/prompt layers are prompt-level instructions ("Nunca trate relato do paciente como achado clínico") with no model-side classifier enforcing it. | `build-patient-context.ts`, `context-hierarchy.ts`. |

## 4. Professional audio flow — fragile spots

| # | Finding | Evidence |
|---|---|---|
| 4.1 | ✅ **Fixed — plan audio cap enforced on the evolution path.** `processEvolutionFormData` now calls `assertAudioWithinPlan` (plan `maxAudioMinutes` 2/3/6, conservative `max(clientDuration, estimateFromBytes)`), returning HTTP 413 before any LLM call; shared by `/api/evolution` and `/api/v1/evolution`. | `src/server/services/evolution-process.ts`, `src/lib/plan-limits.ts`. |
| 4.2 | **Async/2-phase mode is opt-in by size/time**, so a failed single-shot depends on retry paths (overload/timeout/invalid JSON/no transcription). If the single call succeeds with a truncated JSON that still parses, the 2-phase path is not used. | `src/app/actions/ai.ts` around `isLongEvolutionAudio` / `preferTwoPhasePipeline`. |
| 4.3 | **DeepSeek fallback is text-only**: multimodal parts (audio/PDF/image) remain on Gemini's fallback chain; if Gemini is down, a request with audio has no fallback. | `src/lib/evolution-llm-fallback.ts`, `src/lib/deepseek.ts`. |
| 4.4 | **Long audio in a single request relies on Gemini's multimodal limits**; the route's `maxDuration = 300 s` and the per-file 40 MB cap are the only hard guards. | `src/app/api/evolution/route.ts:16`, `evolution-hybrid.ts:29`. |

## 5. Costs & limits — mostly hardened

| # | Finding | Evidence |
|---|---|---|
| 5.1 | ✅ **Fixed — token budget is hard by default in production.** `isHardBudgetEnabled()` returns `true` when `VERCEL_ENV=production` or `NODE_ENV=production`, unless `AI_TOKEN_BUDGET_HARD=0`; explicit `=1` forces hard in dev. Daily limits per plan unchanged (Básico 80k, Profissional 250k, Premium 800k). | `src/lib/ai-orchestrator/token-budget.ts`. |
| 5.2 | **Fail-open without Redis (logged).** `checkAiTokenBudget` still returns `allowed: true` on Redis absence/error for availability, but now logs a warning in production when `hard` is enabled; Edge rate limit remains fail-closed for auth/AI in production; Node in-memory rate limit is per-instance. | `src/lib/ai-orchestrator/token-budget.ts`, `src/lib/rate-limit.ts`. |
| 5.3 | **Rate limits are global per user/IP**, not per feature: `AI_RATE_LIMIT_PER_MINUTE` 15, `AI_RATE_LIMIT_PER_HOUR` 60 via `enforceAiBillingRateLimit`; the B2C routes use `enforceRateLimit` with their own keys. | `src/lib/ai-billing-rate-limit.ts`; `src/app/api/b2c/*/route.ts`. |
| 5.4 | ✅ **Fixed — plan-aware evidence quota (professional chat).** See 2.4. B2C per-profile limit remains flat (40). | `plan-limits.ts`, `evidence-quota.ts`, `health-chat.ts`. |
| 5.5 | **Timeouts are per-call and hand-tuned** (`multimodalTimeoutMs`, 12 s embeddings, 180 s diarization), with no circuit breaker; DeepSeek has a 512-token minimum floor to avoid reasoning truncation. | `src/lib/deepseek.ts`, `src/lib/clinical-chat/embeddings.ts`, `patient-transcribe-chunks.ts`. |

## 6. Provider / configuration drift

| # | Finding | Evidence |
|---|---|---|
| 6.1 | ✅ **Fixed — code default matches deployed config.** `getEvidenceProviderMode()` defaults to `hybrid` (PubMed + Perplexity); `both` is accepted only as a legacy value and collapses to `hybrid` when Consensus is unconfigured. | `src/lib/clinical-chat/evidence-providers.ts`. |
| 6.2 | **Settings drift between `.env.example` and `.env`**: `STT_DIARIZATION_*` is absent in `.env` (diarization off), `DEEPSEEK_API_KEY` is set (fallback on), `GEMINI_MULTIMODAL_FALLBACKS` is set in `.env` only. | `.env:4-10`, env grep. |
| 6.3 | ✅ **Fixed — offline evaluation harness exists.** `scripts/eval-ai.ts` (`npm run eval:ai`) runs deterministic golden cases (B2C/pro risk, R2 route, grounding, PII scrub, red flags) with no network/DB. | `scripts/eval-ai.ts`, `package.json`. |

---

### What is NOT missing (so the docs stay honest)
- Real external evidence APIs with citations, source weighting and anonymized queries do exist (PubMed + Perplexity; Consensus is legacy/optional).
- Real pgvector column + HNSW index + normalized 512-dim `gemini-embedding-001` do exist; the patient filter (`health_profile_id`) is applied and the vector wave now respects the same date window as the other waves.
- Multi-tenant scoping is enforced in Prisma queries (`userId`), B2C profile scoping is explicit, and the vector SQL is patient-scoped.
- Deterministic risk routing, red-flag detectors, grounding audits and strict-prompt policies exist and are unit-testable; the R2 emergency contract is enforced without an LLM in both chats.
