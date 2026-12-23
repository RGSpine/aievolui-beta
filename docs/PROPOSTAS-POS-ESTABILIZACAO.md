# Propostas pós-estabilização (dez/2026)

Itens levantados durante a estabilização de produção que **não** entram nesta
série de PRs (risco/escopo) e devem virar issues com prioridade explícita.
Um item = uma PR. Nenhuma alteração aqui é destrutiva.

---

## P1 — Modularizar arquivos grandes

| Arquivo | Linhas | Proposta | Risco |
|---|---:|---|---|
| `src/app/(b2b)/dashboard/new-evolution/page.tsx` | ~4.236 | Extrair formulário em `new-evolution/_components/`: `IdentificationSection`, `ClinicalSections`, `AudioRecorder`, `AiSuggestions`, `SaveToolbar`. Hook `useNewEvolutionForm` para estado. | Alto (fluxo principal de IA/áudio). Fazer em fases, cada uma com smoke manual. |
| `src/app/actions/clinic-finances.ts` | ~2.747 | Dividir em `actions/finances/{transactions,recurring,extractions,payouts}.ts` (arquivos `"use server"` separados). | Médio (server actions). Manter re-export no arquivo original para não quebrar imports. |
| `src/app/actions/patient.ts` | ~2.510 | `actions/patient/{crud,clinical,metrics}.ts`. | Médio. Contratos de API v1 dependem de services, não do action — conferir. |
| `src/components/dashboard/finances/PatientServicesPanel.tsx` | ~1.575 | Dividir em panel + `ServiceSessionModal`, `ServiceForm`. | Baixo. |
| `src/app/actions/ai.ts` | ~1.381 | `generateEvolution` em módulo próprio (`actions/ai/evolution.ts`), `lib/evolution/pipeline.ts` para as 2 fases. | Médio — é onde a migração Gemini mexeu. |
| `src/server/services/appointments.ts` | ~1.313 | Separar leitura de escrita (queries vs mutações). | Baixo. |

Meta de longo prazo: aviso de ESLint/CI quando um arquivo `src/**` passa de 800 linhas.

## P1 — Crons

1. **`finance-daily-tests` spawna `tsx`** (`src/lib/finance-daily/run-tsx-check.ts`).
   Na Vercel, `node_modules/.bin/tsx` e os scripts fonte podem não existir/execut em
   no runtime da função (bundle não inclui `scripts/`). Sintoma: `Falha ao iniciar tsx`.
   → Reescrever as checagens como funções TS importadas diretamente (mesmo bundle),
   sem `spawn`. Manter um modo local que ainda roda `tsx` via `npm run`.
2. **`crm-sync` / Stripe `resource_missing`** — hoje `isStripeResourceMissing()`
   (`src/lib/stripe-billing-cancel.ts`) trata assinatura/cliente inexistente. Pendente:
   (a) alerta no Sentry com `feature: "cron/crm-sync"` quando acontece; (b) script
   de reconciliação para zerar `stripeSubscriptionId`/`stripeCancelAtPeriodEnd` órfãos.
3. **`url.parse` depreciado** — não há ocorrência em `src/` no momento; ao adicionar
   parsing de URL (ex.: push payloads), usar `new URL()`.

## P2 — Backlog de segurança

1. **Criptografar tokens em repouso**: `patient_google_calendar_account.access_token/refresh_token`
   com `src/lib/fiscal/secrets-crypto.ts` (AES-GCM), backfill idempotente e leitura
   compatível com valores antigos. A RLS (PR de RLS) fecha o PostgREST, mas não protege
   um dump do banco.
2. **`FORCE ROW LEVEL SECURITY` + role runtime** sem ownership (defesa em profundidade
   contra bug de filtro no Prisma). Ver `docs/RLS-REVIEW.md` §6.
3. **Política `user_update_own`** (update da linha inteira via PostgREST) — reavaliar.
4. **`?access_token=` no endpoint de exames** — se provider de webview permitir header,
   migrar para `Authorization` e depreciar a query.

## P2 — Repositório

1. **`public/videos/tutorials/*.mp4`** (~23 MB: `android.mp4` 16 MB, `iphone.mp4` 6,3 MB)
   bloatam cada clone/build. Opções:
   - **Recomendado**: mover para o Storage/Supabase (bucket `images` ou CDN própria) e
     trocar `src/lib/app-install-tutorials.ts` + `instalar-iphone/page.tsx` pela URL pública/CDN;
   - Git LFS (mantém o caminho `/videos/...`, mas exige LFS na Vercel e nos clones);
   - transcodificar para WebM/AV1 e comprimir (QR de câmera não precisa de 1080p).
2. **`next.config.ts` `typescript.ignoreBuildErrors: true`** — mantido de propósito
   (ver `docs/CI-GATES.md`). Remover só depois de `tsc --noEmit` limpo em múltiplos
   deploys e CI obrigatório na branch.
3. **Reescrever histórico** para tirar `dev.db` / nota de memória de commits antigos:
   só se necessário (quebra clones existentes). Hoje: removidos do índice, sem rewrite.

## P3 — Qualidade

1. Smoke e2e de evolução por áudio como cron (`/api/cron/evolution-audio-daily-tests` já
   existe) passar a usar fixture local + TTS com cota própria para não depender de
   rate limit do Google AI Studio.
2. Testes de contrato da API v1 (`/api/v1/*`) gerados a partir dos tipos do app mobile.

---

### Estado dos itens citados na task de estabilização

| Item | Status |
|---|---|
| Áudio em dev (smoke) | `scripts/smoke/evolution-audio.e2e.mts` (rodado manualmente; ver relatório) |
| `finance-daily-tests` runtime tsx | **aberto** (issue acima) |
| `url.parse` | já resolvido (sem ocorrências) |
| `crm-sync` Stripe `resource_missing` | tratado + reconciliação pendente |
