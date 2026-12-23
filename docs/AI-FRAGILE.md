# AI pipeline — fragile, incomplete or over-promised parts

> Categorised audit based on the code (not on the product site). Each item states **what the code does**, **where**, **why it is fragile**, and **what the product likely promises**. Prioritised suggestion is at the top of each category.

## 1. Retrieval / "RAG" — incomplete

| # | Finding | Evidence | Impact |
|---|---|---|---|
| 1.1 | **No embeddings are written on the request path.** `HealthJournalEntry.embedding` is only filled by the manual script `scripts/backfill-journal-embeddings.ts` (`npm run backfill:journal-embeddings`). Journal creation (`src/app/actions/b2c-health.ts`) and intake (`src/lib/b2c/health-intake.ts`) never call `embedDocuments`. | `scripts/backfill-journal-embeddings.ts:85`; zero `embedDocuments` matches under `src/app/**`. | Until someone runs the backfill, the pgvector wave returns nothing: retrieval is structured + lexical only. New entries never get a vector. |
| 1.2 | **The pgvector wave ignores the date window.** The SQL query filters only by `health_profile_id` and `embedding IS NOT NULL`, then orders by cosine distance; the `since` filter applies only to the structured/lexical waves. | `src/lib/clinical-chat/history-retrieval-query.ts` (vector query); structured waves use `createdAt >= since`. | Old entries can outrank recent ones; recency is only a 0.15 weight in `scoreCandidates`. |
| 1.3 | **Retrieval is wired only to the professional chat (Ester).** The patient chat (`health-chat.ts`) never calls `history-retrieval-query.ts`; it uses fixed windows (last 3–5 summaries, 20 journal entries, 14 check-ins). | `run-clinical-chat.ts:239` calls the retrieval; `health-chat.ts` does not. | "Ask questions about previous consultations" from the patient side is answered from a rolling memory dump, not retrieval. There is no unified RAG. |
| 1.4 | **Dormant consultation-embeddings path.** `ClinicalSummary.structured.embedding` is read (`readConsultationEmbedding`) but no code writes it. | `src/lib/clinical-chat/history-retrieval-query.ts` (reader); no writer found. | If the product UI mentions "semantic search over consultations", it is not active. |
| 1.5 | **No chunking, no reranker, no citation of retrieved chunks** beyond the textual `T3.5` block. Retrieval is a single `scoreCandidates` heuristic (weights 1.0 / 0.8 / 0.9 / 0.15, threshold 0.3, topK 8, maxChars 3500). | `src/lib/clinical-chat/history-retrieval-query.ts`. | Retrieval quality is bounded by the JSON domain tags and token overlap; a long entry is truncated to 3500 chars. |
| 1.6 | **Embedding fail-open.** `embedDocuments`/`embedQuery` return `null` on API/network error and the vector wave silently disappears (no metric/alert besides a `logger.warn`). | `src/lib/clinical-chat/embeddings.ts`. | A Gemini embedding outage degrades quality invisibly. |

## 2. Evidence ("crivo de evidências") — real but narrower than implied

| # | Finding | Evidence |
|---|---|---|
| 2.1 | **There is no Cochrane API integration.** The only providers are PubMed E-utilities, Perplexity Sonar and Consensus `/v1/quick_search`. | `evidence-providers.ts`, `evidence-pubmed.ts`, `evidence-perplexity.ts`, `evidence-consensus.ts`; no "cochrane" match in `src/`. |
| 2.2 | **The "sieve" is prompt policy + query anonymization + source weighting**, not a separate screening pipeline: `CLINICAL_STRICT_EXTRACTION_POLICY` in the chat, `analyzeClinicalQuestion` builds ≤2 anonymized queries ("sem nome do paciente"), results are deduped and sorted by `source-weights.ts`. | `analyze-question.ts` (`buildAnonymizedCaseHint`), `evidence-providers.ts` (`MAX_CITATIONS_COLLECT=8`, `MIN_CITATIONS_BEFORE_FALLBACK=3`). |
| 2.3 | **Consensus is not configured.** `.env` has `# CONSENSUS_API_KEY=` (commented). Default mode is `both` (Consensus/Perplexity); `.env` sets `CLINICAL_CHAT_EVIDENCE_PROVIDER=hybrid` (PubMed free + Perplexity fallback). | `.env:116-117`; `getEvidenceProviderMode()` default `"both"`. |
| 2.4 | **Quota is a hard-coded 40 searches/month** per user (professional chat) and per profile (B2C), not a plan-based limit. | `src/lib/clinical-chat/evidence-quota.ts`; `plan-limits.ts:439`; `health-chat.ts:122`. |
| 2.5 | **PubMed filters are publication-type based** (`systematic review[pt]`, `meta-analysis[pt]`, `randomized controlled trial[pt]`, `guideline[pt]`) and evidence level ordering is lexical, not a validated GRADE score. | `evidence-pubmed.ts`, `source-weights.ts`. |

## 3. Guardrails — layered, but not what a marketing page may suggest

| # | Finding | Evidence |
|---|---|---|
| 3.1 | **Emergency path R2 is not zero-LLM in the professional chat.** `classifyProOrchestratorRisk` returns `route: "zero_llm"` for emergency, but `run-clinical-chat.ts:298-300` coerces it to `"Modelo_Economico"` and `:314` only prepends `PRO_EMERGENCY_HINT` to the system instruction before calling Flash. | `src/lib/ai-orchestrator/pro-risk.ts:89`; `run-clinical-chat.ts:298-314`. (B2C R2 is fixed-reply and does short-circuit: `health-chat.ts:668`.) |
| 3.2 | **Grounding audit does not block saving.** `applyClinicalGroundingHarness` collapses ungrounded acronym expansions, removes/strips weak sentences and returns `groundingWarnings`; the warnings are returned to the UI, the draft is still persisted by `saveEvolution`. | `src/lib/clinical-harness.ts`; `src/app/actions/ai.ts` returns warnings. |
| 3.3 | **Red-flag detection is a curated regex list** (adult, musculoskeletal/post-op). Recall is by construction limited; the B2C and pro detectors are separate files with different coverage. | `src/lib/clinical-chat/red-flag-detector.ts`, `src/lib/b2c/assess-patient-report.ts`. |
| 3.4 | **R0 semantic cache is trigram-based**, labelled "semantic" but without embeddings (`similaridade local por trigramas, sem embedding pago`). | `src/lib/b2c/semantic-cache.ts`. |
| 3.5 | **Cross-patient guard is Prisma-scoped + `healthProfileId` on the vector SQL**, which is good, but the grounding/prompt layers are prompt-level instructions ("Nunca trate relato do paciente como achado clínico") with no model-side classifier enforcing it. | `build-patient-context.ts`, `context-hierarchy.ts`. |

## 4. Professional audio flow — fragile spots

| # | Finding | Evidence |
|---|---|---|
| 4.1 | **Plan audio cap (`maxAudioMinutes`) is not enforced on the evolution generation path.** `/api/evolution` enforces 40 MB and rate limit only; the 2/3/6 min plan limit is checked in `clinical-chat`, `finance-agent`, `office-finance/extract`, and in `saveEvolution` only `maxEvolutions` is checked. Duration for the async threshold (180 s) comes from the client-supplied `audioDurationSec`. | `src/app/api/evolution/route.ts` (no `plan-limits` import); `src/app/actions/patient.ts:529`; `plan-limits.ts:78-90`. |
| 4.2 | **Async/2-phase mode is opt-in by size/time**, so a failed single-shot depends on retry paths (overload/timeout/invalid JSON/no transcription). If the single call succeeds with a truncated JSON that still parses, the 2-phase path is not used. | `src/app/actions/ai.ts` around `isLongEvolutionAudio` / `preferTwoPhasePipeline`. |
| 4.3 | **DeepSeek fallback is text-only**: multimodal parts (audio/PDF/image) remain on Gemini's fallback chain; if Gemini is down, a request with audio has no fallback. | `src/lib/evolution-llm-fallback.ts`, `src/lib/deepseek.ts`. |
| 4.4 | **Long audio in a single request relies on Gemini's multimodal limits**; the route's `maxDuration = 300 s` and the per-file 40 MB cap are the only hard guards. | `src/app/api/evolution/route.ts:16`, `evolution-hybrid.ts:29`. |

## 5. Costs & limits — soft by default

| # | Finding | Evidence |
|---|---|---|
| 5.1 | **Token budget is observability-first**: daily limits per plan (Básico 80k, Profissional 250k, Premium 800k, `dailyTokenLimitForPlan`) are tracked in Redis (`ai_token_budget:v1:{userId}:{day}`), but the hard block only happens when `AI_TOKEN_BUDGET_HARD=1` — and `.env` does not set it (soft by default). | `src/lib/ai-orchestrator/token-budget.ts:5,65`; `.env` grep: no `AI_TOKEN_BUDGET_HARD`. |
| 5.2 | **Fail-open without Redis**: `checkAiTokenBudget` returns `allowed: true` on Redis error/misconfiguration, while Edge rate limit is fail-closed only for auth/AI in production. Node in-memory rate limit is per-instance. | `src/lib/ai-orchestrator/token-budget.ts`, `src/lib/rate-limit.ts`. |
| 5.3 | **Rate limits are global per user/IP**, not per feature: `AI_RATE_LIMIT_PER_MINUTE` 15, `AI_RATE_LIMIT_PER_HOUR` 60 via `enforceAiBillingRateLimit`; the B2C routes use `enforceRateLimit` with their own keys. | `src/lib/ai-billing-rate-limit.ts`; `src/app/api/b2c/*/route.ts`. |
| 5.4 | **Evidence quota is not plan-aware**: professional chat `getClinicalChatEvidenceMonthlyLimit()` is a flat `CLINICAL_CHAT_EVIDENCE_SEARCHES_PER_MONTH = 40` (env-overridable, unlimited only for the platform owner/influencer), and B2C has a hard-coded `B2C_EVIDENCE_MONTHLY_LIMIT = 40`; a higher plan gets no more literature searches. | `plan-limits.ts:439`; `evidence-quota.ts`; `health-chat.ts:122`. |
| 5.5 | **Timeouts are per-call and hand-tuned** (`multimodalTimeoutMs`, 12 s embeddings, 180 s diarization), with no circuit breaker; DeepSeek has a 512-token minimum floor to avoid reasoning truncation. | `src/lib/deepseek.ts`, `src/lib/clinical-chat/embeddings.ts`, `patient-transcribe-chunks.ts`. |

## 6. Provider / configuration drift

| # | Finding | Evidence |
|---|---|---|
| 6.1 | **Default evidence mode (`both`) does not include PubMed**, while `.env` overrides to `hybrid`. Code default and deployed config disagree; if the env var is lost in a new environment, PubMed stops being used silently. | `getEvidenceProviderMode()` default `"both"`; `.env:116`. |
| 6.2 | **Settings drift between `.env.example` and `.env`**: `STT_DIARIZATION_*` is absent in `.env` (diarization off), `DEEPSEEK_API_KEY` is set (fallback on), `GEMINI_MULTIMODAL_FALLBACKS` is set in `.env` only. | `.env:4-10`, env grep. |
| 6.3 | **No evaluation harness**: `package.json` has unit/integration test scripts (`test:clinical-chat-retrieval`, `test:evolution-audio-*`) but no golden-case/offline eval for LLM grounding, red flags or evidence citations. | `package.json` test scripts (no `eval`/`benchmark` script). |

---

### What is NOT missing (so the docs stay honest)
- Real external evidence APIs with citations, source weighting and anonymized queries do exist.
- Real pgvector column + HNSW index + normalized 512-dim `gemini-embedding-001` do exist and the patient filter (`health_profile_id`) is applied.
- Multi-tenant scoping is enforced in Prisma queries (`userId`), B2C profile scoping is explicit, and the vector SQL is patient-scoped.
- Deterministic risk routing, red-flag detectors, grounding audits and strict-prompt policies exist and are unit-testable.
