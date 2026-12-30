# Security & LGPD Compliance — AI.Evolui

> Brazilian healthcare platform handling **special-category health data**
> (LGPD art. 11) for patients and healthcare professionals. This document
> describes how we protect that data, who can access what, and what is still
> outstanding.
>
> **Responsible disclosure:** please do **not** open a public issue for security
> problems. Email `contact@aievolui.com` with a description and reproduction
> steps. I aim to acknowledge reports within 48 hours.

---

## 1. Threat model & scope

- **Data**: patient records, clinical evolutions, exams/documents (PDFs, images),
  prescriptions, health journal entries, appointments, billing metadata.
- **Actors**: B2B professionals (solo or clinic teams with intra-user profiles),
  B2C patients (self-service portal/health map), operators (platform owner),
  anonymous internet.
- **Primary risks**: unauthorized cross-tenant/cross-patient exam access,
  public object storage URLs leaking health documents, privilege escalation via
  client-supplied IDs, credential leakage, abuse of AI/billing endpoints.
- **Legal basis**: LGPD art. 11 (special-category data) and art. 46 (technical
  and administrative safeguards).

---

## 2. How health data is protected

### 2.1 Data plane

- **PostgreSQL (Supabase)** accessed only through **Prisma** from server code
  (Server Actions, Route Handlers, workers). The Prisma role is the table owner
  and **bypasses RLS**; PostgREST/Realtime (`anon` / `authenticated` keys) are
  **deny-all** via RLS policies (`USING (false) WITH CHECK (false)`) and the
  catch-all migration `20261209000000_rls_catch_all_nov_2026` + per-table
  migrations.
- **Supabase Storage** buckets:
  - `patient-exams` — **PRIVATE** (exams/documents). No public URLs are served.
  - `evolutions` — **PRIVATE** (clinical evolution PDFs).
  - `images` — public (logos, avatars — non-clinical).
- **Application secrets** live only in server-side env vars. None is prefixed
  `NEXT_PUBLIC_`. `.env*` is gitignored; `.env` is never committed.

### 2.2 Service-role key isolation

`SUPABASE_SERVICE_ROLE_KEY` is read only in `src/lib/supabase-server.ts`
(`createSupabaseAdminClient`), which is imported exclusively by server modules.
Module `server-only` guards prevent accidental client bundling. An audit over
`src/` confirms no `"use client"` file imports the admin client, and no env var
prefixes the service-role key with `NEXT_PUBLIC_`.

---

## 3. Access control model (who sees what)

### 3.1 B2B professional (tenant + intra-user)

- Every patient belongs to a `User` tenant (`Patient.userId`) and optionally to
  an intra-user profile (`Patient.ownerId`, `Patient.isShared`).
- `buildPatientScopeWhere()` restricts every query:
  - `ADMIN` intra-user → all patients of the tenant.
  - `MEMBER` intra-user → only `ownerId == self` or `isShared == true`.
  - No active intra-user profile → **empty scope (fail-closed)**.
- `clinicalPatientWhere` excludes agenda placeholders (`agendaOnly: false`).
- Plan gates (`canAccessPatientDocumentsTab`, `canUsePatientExamFolder`) are
  enforced server-side on every read/write.

### 3.2 B2C patient (owner of their own data)

A patient account is linked via `Patient.authUserId` (Supabase Auth UUID). The
patient can read **only** exams where `Patient.authUserId === session.authUserId`.
Clinical-chat exam analysis and health-map features resolve the same identity.

### 3.3 Public/anonymous

- Anonymous users never reach health data: APIs return `401` before any query.
- Shared document links (WhatsApp/e-mail) use an **HMAC-SHA256** token
  (`DOCUMENT_SHARE_LINK_SECRET`, 60-day TTL) → `302` to a **signed URL** valid
  for **60 seconds** (`/api/document-share`). No public bucket URL is ever
  exposed; the object path comes from the database, never from the client.

### 3.4 Exam file endpoints

`GET /api/patient-exams/[examId]/file` (`src/app/api/patient-exams/[examId]/file/route.ts`):

1. Authenticates via cookie (web) or `Authorization: Bearer` (mobile) through
   `authenticateRequest()`. **JWT in the query string (`?access_token=`) is not
   accepted** — tokens must travel in the header only.
2. Applies rate limiting (`DOCUMENT_SHARE_REDIRECT_RATE_LIMIT`).
3. Authorizes:
   - **Patient owner**: `patient.authUserId === authUserId`.
   - **Professional**: plan gate + intra-user profile + patient inside tenant scope.
   - Otherwise `403` (never reveals whether the exam exists).
4. Resolves the object path **from the database** (`resolveExamStoragePath`,
   from `storage_path` — the single source of truth; `file_url` was dropped),
   validates it against path traversal (`isSafeStorageObjectPath`).
5. Issues a **Supabase signed URL with 60 s TTL** (`PATIENT_EXAM_SIGNED_URL_TTL_SECONDS`),
   with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`.
6. Writes an audit record (`PatientExamAccessLog`).

`?download=1` signs the URL with `Content-Disposition: attachment` (file goes
straight from Storage to the device; no long-lived copy is served by us).

`POST /api/patient-exams/[examId]/file-link` (Bearer required, cookie rejected)
returns the same short-lived signed URL as JSON `{ url, expiresInSeconds, ... }`
for native clients that can send headers. The mobile app downloads the file via
`expo-file-system` with `Authorization` + `x-device-id` and opens it locally —
the JWT never appears in a URL.

---

## 4. Signed URLs

- Generated **only on the server** by `createPatientExamSignedUrl()` using the
  admin client (`src/lib/patient-exam-storage.ts`) — the single module that
  talks to the `patient-exams` bucket.
- **TTL**: `60` seconds (range guidance 60–300 s). The local signing helper
  clamps TTL to `[1, 300]` s.
- Short expiry limits leak windows if a URL lands in browser history/logs; the
  URL is delivered via `302` and never embedded in HTML.
- Expiry is covered by tests: `isLocalSignedUrlValid()` rejects after TTL
  (`tests/unit/patient-exam-access-security.test.ts`) and a Playwright spec
  waits past 60 s (`e2e/patient-exam-security.spec.ts`).

---

## 5. Storage RLS / policies

Versioned in the repository:

- `docs/supabase/patient-exams-private.sql`
  - Sets `storage.buckets.public = false` for `patient-exams`.
  - Drops legacy public-read policies.
  - Explicit deny-all policy for `anon, authenticated` on `storage.objects`
    where `bucket_id = 'patient-exams'`.
  - Uploads/reads happen only via service role on the server.
- `docs/supabase/patient-exams-legacy-url-cleanup.sql`
  - Rewrites old public URLs (`.../object/public/patient-exams/...`) in
    `PatientExam.file_url` and `UserDocumentTemplate.file_url` to the internal
    `exam-storage://<path>` scheme.
- Prisma migrations:
  - `20261222000000_patient_exam_storage_path` — adds `storage_path`.
  - `20261222001000_patient_exam_access_log` — adds audit table with RLS deny-all.
  - `20261222002000_patient_exam_drop_file_url` — backfill residual best-effort,
    aborts if any row lacks `storage_path`, makes `storage_path NOT NULL` and
    **drops `file_url`**.
- Backfill: `npm run backfill:patient-exam-storage` (supports `DRY_RUN=1`).
- RLS check in CI: `scripts/verify-rls-deny-all.ts` applies every migration to an
  ephemeral Postgres and asserts `anon`/`authenticated` cannot read clinical
  tables (`Patient`, `Evolution`, `PatientExam`, `PatientExamAccessLog`, …).

---

### PostGIS catalog objects without RLS (accepted)

Supabase Security Advisor flags `public.spatial_ref_sys` and the PostGIS views
`public.geography_columns` / `public.geometry_columns` as lacking RLS. This is
**expected and accepted**:

- They belong to the `postgis` extension (owner `supabase_admin`); the app role
  `postgres` cannot `ENABLE ROW LEVEL SECURITY` (`must be owner of table
  spatial_ref_sys`) nor `REVOKE` the `PUBLIC` grants (silent no-op).
- They hold no patient data: `spatial_ref_sys` is the public EPSG coordinate
  catalog (8,500 SRIDs); the two views expose only column metadata (and
  `geometry_columns` is empty).
- `anon`/`authenticated` have read-only access (`SELECT`) to them; the app
  never uses PostgREST for tables (storage only), and PostGIS queries run via
  Prisma as `postgres`.
- Action: **do not apply RLS**; mark the advisor finding as accepted. See
  `docs/RLS-REVIEW.md` §3.

---

## 6. Audit logging

- `PatientExamAccessLog` (`src/lib/patient-exam-access-log.ts`) stores **who**
  (`actorUserId`/`actorTenantId` or `actorAuthUserId`), **which exam/file**
  (`examId`, `patientId`, `storagePath`), **when** (`createdAt`), plus `context`
  (`exam_file` | `document_share`), `download`, `ipAddress`, `userAgent`.
- **Never** stores clinical content or signed URLs.
- Writes are best-effort: an audit failure is logged and never blocks a
  legitimate delivery to an already-authorized user.
- RLS deny-all on the table; visible only through Prisma/server tooling.
- **Retention** (`src/lib/patient-exam-access-retention.ts`): default **5 years**
  (1825 days, floor 365) via `PATIENT_EXAM_ACCESS_LOG_RETENTION_DAYS`. The daily
  cron `/api/cron/patient-exam-access-retention` (Vercel Cron, `CRON_SECRET`)
  purges expired rows and reports **anomalies** (same identity with ≥ 20
  accesses in 60 min, configurable) to the logger for human review.

---

## 7. Rate limiting

- Application layer: `enforceRateLimit()` (`src/lib/rate-limit.ts`) with
  Upstash/Redis when configured (`UPSTASH_REDIS_REST_URL/TOKEN` or
  `KV_REST_API_URL/TOKEN`), else in-memory. Configs include
  `LOGIN_RATE_LIMIT`, `SIGNUP_RATE_LIMIT`, `AI_GENERATION_RATE_LIMIT`,
  `DOCUMENT_SHARE_REDIRECT_RATE_LIMIT`, `EVOLUTION_PDF_DOWNLOAD_RATE_LIMIT`.
- Edge layer: `src/lib/edge-ratelimit.ts` + `@upstash/ratelimit` for Auth / IA /
  general API. In **production**, Auth and IA are **fail-closed (HTTP 503)** if
  Redis is unavailable; general API remains fail-open.
- Billing/LLM abuse: `AI_RATE_LIMIT_PER_MINUTE` (default 15) and
  `AI_RATE_LIMIT_PER_HOUR` (default 60) via `enforceAiBillingRateLimit`.
- See `docs/SECURITY-RATE-LIMIT-ROADMAP.md` and `docs/AI-BILLING-RATE-LIMIT.md`.

---

## 8. Content Security Policy & security headers

Configured in `next.config.*` for all routes:

- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`: camera/microphone self only; geolocation/payment/usb off
- **CSP** is built by a single testable module (`src/lib/security/csp.ts`,
  `buildContentSecurityPolicy`) consumed by `next.config.ts`:
  - `default-src 'self'`
  - `script-src` in **production**: `'self' 'unsafe-inline' https://vercel.live https://js.stripe.com https://www.googletagmanager.com https://www.google-analytics.com`
    — no `'unsafe-eval'` in production (`'unsafe-eval'` is added only in
    development for React debugging). A nonce/`'strict-dynamic'` path is
    implemented in the builder (opt-in) for the next step (forces dynamic
    rendering, see roadmap).
  - `img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com ...`
  - `connect-src 'self' https://*.supabase.co https://generativelanguage.googleapis.com https://api.consensus.app https://api.perplexity.ai https://eutils.ncbi.nlm.nih.gov https://api.stripe.com ...`
  - `media-src 'self' blob:`, `worker-src 'self' blob:`
  - `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`
  - `form-action 'self' https://checkout.stripe.com`
  - `upgrade-insecure-requests`
- New external domains must be added explicitly to `connect-src`/`script-src` —
  never a `*` wildcard.
- Defense in depth: `X-Content-Type-Options: nosniff` and explicit
  `Content-Disposition` on file downloads.

---

## 9. Testing

Security regressions are covered by Node tests (run with `npm run test:unit`)
and Playwright:

- `tests/unit/patient-exam-access-security.test.ts`
  - unauthenticated → 401; invalid token → 401;
  - scope isolation between tenants/intra-users (cross-patient access denied);
  - signed URL expires after TTL; tampered signature rejected; TTL clamp ≤ 300 s;
  - path traversal rejection.
- `tests/unit/patient-exam-route-auth.test.ts`
  - drives the real route handler with mocked dependencies: `401`, `403`,
    `302 → signed URL`, `?download=1`, audit logging, storage not called on denial.
- `tests/unit/patient-exam-security-extra.test.ts`
  - HMAC share token expiry/tampering; `exam-storage://` never becomes a public URL;
    Storage SQL enforces private bucket + deny-all.
- `src/lib/patient-exam-storage.test.ts`
  - legacy URL → path extraction, download-name sanitization, safe path validation.
- `tests/unit/patient-exam-file-link-route.test.ts`
  - Bearer required (cookie-only → 401); cross-tenant → 403; patient owner gets
    `{ url, expiresInSeconds: 60 }` and audit record.
- `tests/unit/patient-exam-access-retention.test.ts`
  - LGPD retention default (5 years), floor (365 d), cutoff math.
- `tests/unit/csp-policy.test.ts`
  - production CSP has no `unsafe-eval`; dev does; nonce path uses
    `'strict-dynamic'`; no wildcard in `connect-src`.
- `tests/unit/security-ci-config.test.ts`
  - CI runs gitleaks (history), `npm audit --omit=dev --audit-level=high`, and
    ephemeral-Postgres RLS verification.
- `e2e/patient-exam-security.spec.ts` (Playwright, needs running app + fixtures)
  - anonymous 401; cross-patient 403/404; signed URL expires after 60 s.

---

## 10. Honest roadmap — known gaps / next steps

1. **Git history (decision: not rewriting)**: `dev.db` was committed in the
   root commit (`49eb2be`) and **is already in `origin/main`** (pushed). Its
   blob was inspected: 3 tables, 1 row in `_prisma_migrations` — **no clinical
   data** (0 rows in `Patient`/`Evolution`). Rewriting history would require a
   force-push to every remote branch and invalidate hashes/PRs, so the decision
   was to **keep history as-is** and document that the file carries no patient
   data. If a clean history is ever required, the command is
   `git filter-repo --invert-paths --path dev.db` followed by a coordinated
   force-push.
2. **Key rotation**: no live credentials were found in git history (`.env` is
   gitignored and never committed). However, any secret ever shared in chat,
   screenshots, or dev machines should be rotated as hygiene — see the rotation
   checklist in §10.2 below.
3. **Legacy public URLs (executed in production)**: ran
   `npm run backfill:patient-exam-storage` (0 pending — all 29 `PatientExam`
   rows already had `storage_path`) and
   `docs/supabase/patient-exams-legacy-url-cleanup.sql` via Supabase CLI
   (`PatientExam."fileUrl"` → `exam-storage://<path>` on 29 rows;
   `UserDocumentTemplate.file_url` on 1 row). Then applied migrations
   `20261222000000_patient_exam_storage_path`,
   `20261222001000_patient_exam_access_log` and
   `20261222002000_patient_exam_drop_file_url` (`fileUrl` dropped,
   `storage_path` NOT NULL). Note: the legacy column is `"fileUrl"` (camelCase)
   on `PatientExam` and `file_url` on `UserDocumentTemplate`.
4. **Apply Storage SQL (done in production)** — `docs/supabase/patient-exams-private.sql`
   and `docs/supabase/evolutions-private.sql` were applied via Supabase CLI.
   Both `patient-exams` and `evolutions` buckets are private (`public = false`)
   with explicit `deny_all_*_objects` policies for `anon`/`authenticated`. The
   `evolutions` legacy public URLs (`Evolution."pdfUrl"`) were rewritten to
   `evolution-storage://<path>` by migration
   `20261222003000_evolution_pdf_legacy_url_cleanup` (167 rows, 0 remaining).
5. **CSP nonce rollout** (optional next step): the builder already supports
   `nonce`, but enabling it forces **all** pages to dynamic rendering — requires
   measuring static/marketing pages impact first. `'unsafe-inline'` remains
   for Next.js hydration/inline theme scripts.
6. **RLS in CI** currently targets a clean ephemeral Postgres (`anon`/
   `authenticated` roles); PostgREST-level e2e (`scripts/test-postgrest-rls.sh`)
   still runs against staging manually.
7. **Secret scanning**: gitleaks runs in CI on push/PR. A pre-commit hook
   (`gitleaks protect --staged`) is optional local hardening not enforced by the
   repo.

---

## 10.1 Completed hardening (previously in the roadmap)

- **`PatientExam.file_url` removed** — migration
  `20261222002000_patient_exam_drop_file_url` backfills residual rows, makes
  `storage_path NOT NULL`, drops `file_url`; all reads/writes use `storage_path`.
- **Audit log retention & review** — 5-year LGPD retention cron and anomaly
  detection (`src/lib/patient-exam-access-retention.ts` +
  `/api/cron/patient-exam-access-retention`).
- **CSP** — production no longer allows `'unsafe-eval'`; single CSP builder with
  optional nonce/`'strict-dynamic'`.
- **Mobile token** — `?access_token=` removed from auth and from the mobile flow;
  native clients use `POST .../file-link` with `Authorization: Bearer` and
  download via `expo-file-system` with headers.
- **CI** — gitleaks secret scan (full history), `npm audit --omit=dev
  --audit-level=high`, and ephemeral-Postgres RLS deny-all verification.

---

## 10.2 Key rotation checklist (manual, provider consoles)

Rotate in this order; each provider invalidates the old value immediately, so
update Vercel env vars + redeploy and the local `.env` right after each step.

1. **Supabase** (Dashboard → Project Settings → API / Database):
   - Reset `service_role` key and the JWT secret (rotates `anon` too; all
     sessions must re-login). Update `SUPABASE_SERVICE_ROLE_KEY` /
     `SUPABASE_ANON_KEY` in Vercel (Production + Preview + Development) and local
     `.env`.
   - Reset the database password (Settings → Database → Reset password). Update
     `DATABASE_URL` and `DIRECT_URL` (pooler host `aws-1-us-east-2.pooler.supabase.com`,
     ports 6543/5432) in Vercel and local `.env`; run `npm run db:patch-env`.
   - Rotate `SUPABASE_ACCESS_TOKEN` (Account → Access Tokens).
2. **Vercel** (Dashboard → Settings → Environment Variables):
   - Re-generate `CRON_SECRET` (used by `/api/cron/patient-exam-access-retention`
     and other cron routes). Update the Vercel env and redeploy.
   - Rotate KV/Upstash (`KV_REST_API_URL`, `KV_REST_API_TOKEN`,
     `KV_REST_API_READ_ONLY_TOKEN`) in the Redis provider console (Upstash →
     Tokens) — these drive the edge rate limiter; after rotation the limiter
     stays fail-closed until envs are updated.
3. **AI providers**: rotate `GEMINI_API_KEY` / `GOOGLE_AI_API_KEY`, `PERPLEXITY_API_KEY`,
   `DEEPSEEK_API_KEY` (server-only envs, never `NEXT_PUBLIC_`).
4. **Payments**: rotate Stripe secret key and webhook signing secret
   (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`); update the webhook endpoint
   secret in Stripe Dashboard.
5. **Monitoring & links**: rotate `SENTRY_DSN` (create a new project/client key)
   and `DOCUMENT_SHARE_LINK_SECRET` (HMAC for share links — rotating invalidates
   existing share links).
6. **Post-rotation verification**: hit `/api/health` (or the exam file endpoint),
   confirm the cron route returns 401/200 as expected with the new
   `CRON_SECRET`, and check Vercel logs for auth errors. The app degrades
   fail-closed (signed URLs and admin Storage calls fail) until all envs match.

---

## 11. Reporting a vulnerability

Do not open public issues for security problems. Contact the maintainers
privately with reproduction steps, affected routes, and expected impact. We aim
to acknowledge within 72 hours, as required by responsible-disclosure practice
for health-data incidents (LGPD art. 48).
