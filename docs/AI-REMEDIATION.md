# AI pipeline remediation plan

> Companion to `ARCHITECTURE.md`, `ARCHITECTURE.pt-BR.md` and `AI-FRAGILE.md`. Each item maps a finding to a concrete change in the codebase.
>
> **Scope note (user clarification):** the evidence stack is deliberately **PubMed E-utilities + Perplexity Sonar**. Cochrane is not an integration and Consensus is an optional, unconfigured path. Items 6, 7 and 8 below normalise that decision instead of adding new providers.
>
> **Execution status (Dec 2026, step-by-step pass):**
> - ✅ **#1 done** — `src/lib/b2c/journal-embedding.ts` + `scheduleJournalEmbedding` wired into all journal write paths + cron `/api/cron/backfill-journal-embeddings` (daily, `CRON_SECRET`) + CLI script refactored.
> - ✅ **#2 (vector date window) done** — `fetchVectorCandidates` now filters `created_at >= $4` with the same `since` as the other waves. Patient-chat retrieval was **deferred** (explicitly still fixed-window; tracked in `AI-FRAGILE.md` 1.3, option B documented).
> - ✅ **#3 done (option A)** — `run-clinical-chat.ts` short-circuits R2 with `PRO_EMERGENCY_CANONICAL_REPLY` (`pipeline: "r2-canonical"`, no model/budget/evidence).
> - ✅ **#4 done** — `requiresClinicalReview` emitted by `applyClinicalGroundingHarness` when `diagnostico`/`conduta` carry ungrounded terms; Nova Evolução UI checkbox; `saveEvolution` refuses without `clinicalReviewAcknowledged` and stamps it on confirm.
> - ✅ **#5 done** — `assertAudioWithinPlan` in `processEvolutionFormData` (413 before LLM; covers web + v1 + Storage async path).
> - ✅ **#6 done** — default provider `hybrid`; legacy `both` → `hybrid` without Consensus; Consensus label softened to "Literatura" in UI; `stripPiiFromQuery` (CPF/phone/email/name); plan-aware evidence quota (20/40/80) wired in 4 call sites; docs/diagrams/marketing grep for "Cochrane"/"Consensus" done (no user-facing claims remain; only legacy connector code/comments).
> - ✅ **#8 done** — `isHardBudgetEnabled()` is true in production by default (`AI_TOKEN_BUDGET_HARD=0` opts out) + production warning log when Redis is missing under hard budget.
> - ✅ **#10 done** — `scripts/eval-ai.ts` + `npm run eval:ai` (8 deterministic golden cases, offline).
> - ⏳ **Not done:** #7 (folded into #2), #9 (dormant `ClinicalSummary.structured.embedding` path — choose removal vs writer), patient-chat retrieval (option A), automated tests for the new helpers beyond `eval:ai`.

## Priority legend
- **P1** — silent degradation or real cost/clinical risk; do first.
- **P2** — divergence between code and expected behaviour; should be fixed before demos.
- **P3** — hygiene / hardening.

---

## 1. P1 — Embeddings are not written on the request path

**Finding:** `Embeddings` (`HealthJournalEntry.embedding`) are only populated by `scripts/backfill-journal-embeddings.ts`. `addHealthJournalEntry` and `updateHealthJournalEntry` (`src/app/actions/b2c-health.ts:1172,1257`) never call `embedDocuments`.

**Fix (write path):**
- In `addHealthJournalEntry` (`src/app/actions/b2c-health.ts`), after `prisma.healthJournalEntry.create` succeeds, schedule the embedding. Do **not** block the user's response: the triage that follows is already non-blocking, so piggyback the same pattern.
  ```ts
  // fire-and-forget, same shape as triage; failure must not break the save
  void embedJournalEntryAndPersist(created.id).catch((err) =>
    logger.warn("journal embedding falhou", { entryId: created.id, err }),
  );
  ```
- Same for `updateHealthJournalEntry` when `body` or `domains` changes (regenerate; otherwise keep the old vector).
- Implement `embedJournalEntryAndPersist` in a small lib (e.g. `src/lib/b2c/journal-embedding.ts`) that reuses `embeddingTextForJournal` + `embedDocuments` from `src/lib/clinical-chat/embeddings.ts` and writes via `prisma.$executeRaw` (`UPDATE "HealthJournalEntry" SET embedding = $2::vector(512) WHERE id = $1`).
- Add an `after()` (Next.js 16 `next/server`) hook if available in the runtime, otherwise a `setImmediate`/`queueMicrotask` fire-and-forget as above; keep it best-effort (embedding `null` → log only).
- **Cron safety net (optional, P2):** a Vercel Cron route `src/app/api/cron/backfill-journal-embeddings/route.ts` (protected by `CRON_SECRET`, `maxDuration = 300`) that calls the same helper in batches; it replaces the manual script in production.

**Acceptance:** new journal entries have a non-null `embedding` within seconds; `history-retrieval-query.ts` vector wave returns candidates without running the manual script; failures are logged (`journal_embedding_failed`) and never surface to the user.

## 2. P1 — Vector SQL ignores the date window and the retrieval is only wired to the pro chat

**Finding:** vector query filters only `health_profile_id` + `embedding IS NOT NULL` (no `since`), while structured/lexical waves use `createdAt >= since`. Patient chat never calls the retrieval.

**Fix:**
- Pass the same `since`/`until` bounds into `fetchVectorCandidates` (`src/lib/clinical-chat/history-retrieval-query.ts`) and add `AND "created_at" >= $4` (date window derived from `sinceMonths` as the other waves do). Keep an optional "no floor" flag if long-term entries must remain reachable — but make it explicit at the call site.
- Decide the patient side:
  - **Option A (recommended for coherence):** wire `history-retrieval` into `buildHealthContextBlock` when the patient asks about history (same `shouldRetrieveHistory` intent gate used by the pro chat), injecting the `T3.5` block as a labelled section and keeping the existing fixed windows as `T1–T4`.
  - **Option B (cost-free):** document explicitly that "perguntas sobre consultas anteriores" on the patient side uses the fixed windows, not retrieval, and remove/rename UI copy that promises semantic memory.
- Add a metric/log when the vector wave returns 0 candidates while structured returned >0 (helps detect missing embeddings / date mismatch).

**Acceptance:** vector query respects the same window as the other waves; either the patient chat retrieves with intent gate, or the docs/UI state fixed-window behaviour.

## 3. P1 — R2 emergency contract diverges between classifier and chat executor

**Finding:** `classifyProOrchestratorRisk` returns `route: "zero_llm"` for emergency, but `run-clinical-chat.ts:298-300` coerces it to `Modelo_Economico` and only prepends `PRO_EMERGENCY_HINT` before calling Flash. B2C R2 is fixed-reply and does short-circuit (`health-chat.ts:668`).

**Fix (choose one and codify):**
- **A — make R2 truly LLM-free (recommended):** in `run-clinical-chat.ts`, before token budget and before any model call, if `decision.risk === "R2"` return a fixed safety package (same idea as `emergencyReplyForPackage` in B2C: emergency numbers, "ligue SAMU 192 / procure pronto-socorro", no diagnosis, no evidence search). Reuse/extract the B2C package texts into a shared module (`src/lib/clinical-safety/emergency-package.ts`) and store the assistant message with `pipeline: "r2-canonical"`.
- **B — accept the LLM but fix the contract:** remove `zero_llm` from `routeFor("R2")` and document that R2 is a *prompt-augmented* Flash response with a fixed emergency prefix. Only choose B if an LLM is needed to phrase the context.

Also add a unit test for the chosen contract (`pro-risk.test.ts` already checks `risk === "R2"`; extend it to assert the executor branch with a mocked model — e.g. `model not called` for A).

**Acceptance:** a regex-matched emergency in the pro chat never reaches a paid LLM call (A) or the classifier/executor/test agree on `routeFor("R2")` (B).

## 4. P2 — Grounding audit returns warnings but does not block persistence

**Finding:** `applyClinicalGroundingHarness` collapses ungrounded acronym expansions and flags terms, returning `groundingWarnings`; the draft is still persisted by `saveEvolution`.

**Fix:**
- Keep the non-blocking behaviour for routine text (the professional is the final editor), but add a blocking gate for the **deterministic red-line** subset:
  - if `field === "diagnostico"` (or `conduta`) contains ungrounded clinical terms from `findUngroundedClinicalTerms` → downgrade to `needsReview` and require explicit professional confirmation before `saveEvolution` (UI flag `requiresReview: true`, checked server-side on save).
  - if a hallucinated acronym expansion was collapsed, append a visible banner in the generated document ("termos removidos por falta de base na transcrição").
- Persist `groundingWarnings` in the `Evolution` metadata/artifacts JSON for audit (LGPD-safe: no extra PII; already derived from the transcript).
- Add an automated regression test with real transcripts that contain an unexplained acronym (e.g. "IG" without context) asserting the expansion is removed.

**Acceptance:** no silent ungrounded `diagnostico` can be saved without a `reviewedBy`/flag; the UI visibly reports removed terms.

## 5. P2 — Plan audio cap not enforced on the evolution generation path

**Finding:** `/api/evolution` has no `plan-limits` import; `maxAudioMinutes` (2/3/6) is enforced only in `clinical-chat`, `finance-agent`, `office-finance/extract`. The evolution path uses the client-supplied `audioDurationSec` for the async threshold and relies on `saveEvolution` for `maxEvolutions`.

**Fix:**
- In `/api/evolution/route.ts` (and in `runEvolutionFromPayload` / `evolution-hybrid.ts` for the Server Action path), after resolving the authenticated user and before any LLM call: compute `effectivePlan` + `maxAudioSecondsFromLimit(limits.maxAudioMinutes)` and reject with 413 when `audioDurationSec > maxSec` — with a clear message ("Gravação excede o limite do seu plano (X min por envio)" — reuse `formatAudioLimitPhrase`).
- Do not trust the client duration alone: measure the audio bytes + duration server-side (the code already estimates seconds in `estimateSecondsFromBytes` for B2C). Use `Math.max(clientDuration, serverEstimate)` conservatively, or derive duration from the uploaded file metadata when available.
- Make the check shared (a small helper `assertEvolutionAudioWithinPlan(user, durationSec)`) so the route and the Server Action behave identically.
- Update `AI-FRAGILE.md` / docs once done.

**Acceptance:** a Básico user sending 5 min audio gets a 413 before the model call; Premium keeps 6 min; the check is covered by a unit test on the helper.

## 6. P2 — Evidence stack: make PubMed + Perplexity explicit, drop references to Cochrane/Consensus in product/config

**Decision (confirmed with the user):** the evidence providers are **PubMed E-utilities (free) + Perplexity Sonar (paid)**. Cochrane is not integrated; Consensus is not used.

**Fix:**
- **Config:** set `CLINICAL_CHAT_EVIDENCE_PROVIDER=hybrid` as the code default in `getEvidenceProviderMode()` (`evidence-providers.ts`), so the default matches the deployed `.env` — the current default `both` silently drops PubMed when the env var is missing in a new environment. Keep `both` as an accepted legacy value (or map it to `hybrid` when `CONSENSUS_API_KEY` is absent).
- **Consensus code:** keep the module but make it clearly optional/unused (no UI/copy mentions). Consider removing `consensus` from `EvidenceProviderMode` if no environment will use it — smaller surface, fewer secrets to protect. If kept, `isClinicalEvidenceSearchAvailable` must not depend on `CONSENSUS_API_KEY` in `hybrid` mode (it already doesn't; make sure no doc says otherwise).
- **Docs/copy:** any product page that says "Cochrane" or "Consensus" must be corrected to "PubMed + Perplexity" (grep marketing strings under `src/app/**`, `README*`, `docs/**`). Add a short "Evidence sources" block to the README/site: PubMed E-utilities (`esearch` + `esummary`), Perplexity Sonar (`sonar`), filters by publication type, monthly quota.
- **Anonymized queries:** strengthen `analyzeClinicalQuestion` prompt rule already present ("sem nomes próprios, CPF, telefone, endereço…") with a server-side post-filter: drop/replace any query that still contains digits resembling CPF/phone (`\d{11}`, `\d{3}\.\d{3}`, etc.) and log a warning — the query goes to NCBI/Perplexity as-is today, so a model slip leaks.
- **Quota:** replace the flat `CLINICAL_CHAT_EVIDENCE_SEARCHES_PER_MONTH = 40` with `getClinicalChatEvidenceMonthlyLimit(plan)` (e.g., Básico 20, Profissional 40, Premium 80, owner/influencer unlimited) — `evidence-quota.ts` already receives the user's email/plan via `plan-limits`; pass `userPlan` through. Keep the env override. Update B2C's hard-coded `40` (`health-chat.ts:122`) to a named constant in `plan-limits.ts` too.
- **Default model:** `PERPLEXITY_SONAR_MODEL` defaults to `sonar`; document it and the PubMed `NCBI_API_KEY` rate-limit benefit in the stack table.

**Acceptance:** fresh env without `.env` still uses PubMed + Perplexity; no "Cochrane"/"Consensus" claim on site/docs; queries with CPF/phone patterns are dropped; quota reflects the plan.

## 7. P2 — RAG for patient chat: decide and codify

Covered in item 2. Additional: keep a single source of truth in `docs/ARCHITECTURE*.md` — the patient chat either retrieves (with intent gate) or is documented as fixed window.

## 8. P3 — Cost guardrails fail-open without Redis

**Finding:** `checkAiTokenBudget` returns `allowed: true` when Redis is absent/errored; `AI_TOKEN_BUDGET_HARD` is not set in `.env` → soft budget only. In-memory rate limits are per instance.

**Fix:**
- In production, default `isHardBudgetEnabled()` to `true` unless explicitly `AI_TOKEN_BUDGET_HARD=0` (or set `AI_TOKEN_BUDGET_HARD=1` in the production env). Keep the soft-warn path for non-prod.
- Make Redis absence in production *observable*: log an error and emit a Sentry warning on the first request per instance when `getRedis()` returns null (throttle to 1/instance); keep fail-open for availability but make the cost risk visible.
- Consider a per-plan cap on evidence searches (item 6) and on transcription minutes per day as complementary guards.
- `rate-limit.ts` in-memory fallback: fine for dev, but in production document that `UPSTASH_REDIS_REST_*`/`KV_REST_API_*` are required; the Edge already fails closed for auth/AI.

**Acceptance:** prod deployment blocks over-budget users by default; a Sentry event exists for Redis unavailability; no change for dev/test.

## 9. P3 — `ClinicalSummary.structured.embedding` dormant path

**Finding:** the reader exists in `history-retrieval-query.ts` but nothing writes it. Two entries: consultation summaries are never embedded.

**Fix:** either
- remove the dead reader + migration column, **or**
- write the embedding during `ClinicalSummary.create` in `health-intake.ts` (same helper as journal), and include it in the retrieval waves with a `source: "consultation"` discriminator.
Prefer removal if no product requirement exists — dead paths confuse maintenance and audit.

**Acceptance:** no read-without-writer path; if kept, consultation summaries are retrieved with a test.

## 10. P3 — No LLM evaluation harness

**Finding:** `package.json` has unit/integration tests but no golden-case eval for grounding, red flags or evidence citations.

**Fix:**
- Add `scripts/eval-ai.ts` + `npm run eval:ai` (offline, no CI blocking by default) with a small golden set per flow:
  - **Grounding:** transcriptions with invented acronyms → assert removed; hallucinated methods → assert flagged.
  - **Red flags:** adult/post-op emergency phrases → assert R2 and emergency package (per item 3 choice).
  - **Evidence:** fixed questions → assert `needsLiterature` and query anonymisation (no CPF/name); assert citations count/order.
  - **RAG:** seed journal entries + embeddings → assert top-k respects `healthProfileId`, date window and threshold.
- Run it as a `cron`/manual job against staging and store the report in Sentry/logs; compare against previous run to catch model changes (`modelVersion` is logged per call).
- Tests should be deterministic against the **deterministic** layers (no network), and a separate opt-in `eval:ai:live` can hit Gemini with a fixed prompt set.

**Acceptance:** `npm run eval:ai` passes locally; a prompt/model change regression is visible in the diff.

---

## Suggested order

1. #1 (write embeddings + cron) — unblocks retrieval and fixes the biggest "RAG exists but is dead" gap.
2. #2 (date window + patient chat decision) — correctness and honest docs.
3. #3 (R2 contract) — clinical safety contract.
4. #6 (evidence hygiene: default mode, copy, query filter, quota) — matches the user's PubMed + Perplexity decision.
5. #5 (plan audio cap) + #8 (hard budget default) — cost control.
6. #4 (grounding review gate), #9 (dead path), #10 (eval harness).

## Definition of done for the remediation
- `docs/ARCHITECTURE.md` / `.pt-BR.md` / `AI-FRAGILE.md` updated to reflect the new state (remove resolved findings).
- Each change has at least one test or a documented manual verification.
- No new secrets with `NEXT_PUBLIC_`; all model keys server-only.
