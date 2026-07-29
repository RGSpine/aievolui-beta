# Suite diária — Consultório Financeiro

Qualidade contínua do caixa/agenda/fiscal (paridade com a suite de áudio longo).

## Gatilhos

| Canal | Detalhe |
|-------|---------|
| Vercel Cron | `GET /api/cron/finance-daily-tests` — **04:30 UTC** (`vercel.json`) |
| Self-hosted | `startFinanceDailyScheduler()` via `instrumentation.ts` (só `NODE_ENV=production`, não-Vercel) |
| Manual | `npm run test:finance-daily` |

Auth do cron: header `Authorization: Bearer $CRON_SECRET`.

Throttle: no máximo 1 corrida completa / 24h (salvo `FINANCE_DAILY_FORCE=1` ou `?force=1`).

## Checks

1. **Unitários** — `finance-rbac-p2`, `finance-security`, `finance-manual-sim`
2. **QA caixa↔agenda** — `scripts/qa-finance-caixa-vinculo.ts`
3. **QA paciente↔agenda** — `scripts/test-finance-patient-agenda-flow.ts`
4. **Smoke staging** — `scripts/smoke-finance-staging.ts`  
   Fluxo: venda → agenda → COMPLETED → caixa → (opcional) NFS-e

## Comandos

```bash
FINANCE_DAILY_FORCE=1 npm run test:finance-daily
npm run smoke:finance-staging
FINANCE_SMOKE_NFSE=1 npm run smoke:finance-staging
# emissão real Notaas (só staging consciente):
FINANCE_SMOKE_NFSE=1 FINANCE_SMOKE_NFSE_LIVE=1 npm run smoke:finance-staging
```

## Env

| Variável | Efeito |
|----------|--------|
| `DATABASE_URL` | Obrigatória para QA DB + smoke |
| `FINANCE_DAILY_FORCE=1` | Ignora throttle 24h |
| `FINANCE_DAILY_AUTO=0` | Desliga scheduler self-hosted |
| `FINANCE_SMOKE_STAGING=0` | Omite check 4 na suite |
| `FINANCE_SMOKE_NFSE=1` | Valida payload NFS-e no smoke |
| `FINANCE_SMOKE_NFSE_LIVE=1` | POST `/emitir` real (requer `NOTAAS_API_KEY`) |
| `CRON_SECRET` | Auth do endpoint cron |

## Persistência

Modelo `FinanceDailyRun` + fallback `test-fixtures/finance-daily-last-run.json`.

Código: `src/lib/finance-daily/`.
