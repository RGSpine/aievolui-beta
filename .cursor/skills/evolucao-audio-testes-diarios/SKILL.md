---
name: evolucao-audio-testes-diarios
description: >-
  Suite diária de integridade para captação, upload Storage, enfileiramento assíncrono,
  worker cron, transcrição e observabilidade de áudio longo na Nova Evolução. Usar
  quando validar regressões PRO >4 min, rodar testes E2E staging, Playwright Safari,
  jobs presos, CRON_SECRET/kick, ou executar loop 24h de monitorização. Gatilhos:
  test:evolution-audio-daily, test-pro-audio-async-e2e, Playwright evolution-long-audio,
  heartbeat áudio, integridade transcrição.
---

# Testes diários — áudio evolução (captação · interpretação · transcrição)

> Agente de **monitorização contínua**. A aplicação corre a suite **automaticamente a cada 24 h** — sem comandos externos.

## Execução automática (integrada na app)

| Ambiente | Mecanismo |
|----------|-----------|
| **Vercel (produção/staging)** | Cron diário `GET /api/cron/evolution-audio-daily-tests` às 04:00 UTC (`vercel.json`) |
| **Self-hosted (`next start`)** | Scheduler interno em `src/instrumentation.ts` — intervalo 24 h após boot |
| **Manual / debug** | `npm run test:evolution-audio-daily` |

Pré-requisitos para auto-run (validados antes de cada corrida):

- `DATABASE_URL` — histórico em `EvolutionAudioDailyRun`
- `CRON_SECRET` — auth do cron
- `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` — E2E Storage

Estado persistido: tabela Prisma `EvolutionAudioDailyRun` (+ fallback local `test-fixtures/evolution-audio-daily-last-run.json`).

Motor: [`src/lib/evolution-audio-daily/run-suite.ts`](../../../src/lib/evolution-audio-daily/run-suite.ts)

Desactivar scheduler self-hosted: `EVOLUTION_AUDIO_DAILY_AUTO=0`

Forçar corrida (cron ou manual): `?force=1` ou `EVOLUTION_AUDIO_DAILY_FORCE=1`

## Comando manual (opcional)

```bash
npm run test:evolution-audio-daily
```

Loop contínuo shell (legado — preferir cron/scheduler interno):

```bash
npm run test:evolution-audio-daily:loop
```

Forçar nova corrida antes de 24 h:

```bash
EVOLUTION_AUDIO_DAILY_FORCE=1 npm run test:evolution-audio-daily
```

Estado da última corrida: `test-fixtures/evolution-audio-daily-last-run.json`

Orquestrador manual: [`scripts/run-evolution-audio-daily-suite.ts`](../../../scripts/run-evolution-audio-daily-suite.ts)

## Mapa das 10 categorias

| # | Categoria | Implementação inline |
|---|-----------|---------------------|
| 1 | Integração Storage → async | `checks/unit-thresholds.ts` |
| 2 | E2E staging ~5 min | `checks/e2e-async.ts` |
| 3 | Safari iOS | preflight (Playwright no runner local) |
| 4 | Edge cases | `checks/unit-thresholds.ts` |
| 5 | CRON + kick + jobs presos | `checks/production-health.ts` |
| 6 | Limites STARTER | `checks/starter-limits.ts` |
| 7 | Schemas FormData | `checks/schemas.ts` |
| 8 | Gemini smoke (opcional) | `checks/e2e-async.ts` + `RUN_GEMINI_SMOKE=1` |
| 9 | Mobile audioSizeBytes | `checks/schemas.ts` |
| 10 | Observabilidade 24 h | `checks/production-health.ts` |

## Variáveis de ambiente

| Variável | Uso |
|----------|-----|
| `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` | Playwright login + utilizador PRO no Prisma |
| `E2E_EVOLUTION_BASE_URL` | Staging/prod (Playwright + kick HTTP) |
| `CRON_SECRET` | Validar `GET /api/cron/evolution-jobs` |
| `RUN_GEMINI_E2E=1` | E2E com worker + Gemini (custo API) |
| `RUN_GEMINI_SMOKE=1` | Fumaça Flash no passo #8 |
| `E2E_AUDIO_DURATION_SEC` | Default 310 (~5 min) |
| `E2E_STUCK_JOB_MINUTES` | Default 30 — alerta jobs presos |
| `EVOLUTION_AUDIO_DAILY_FORCE=1` | Ignora throttle 24 h |
| `E2E_STRICT=1` | E2E staging falha se utilizador/storage indisponível |
| `EVOLUTION_AUDIO_DAILY_AUTO=0` | Desactiva scheduler em `next start` |
| `EVOLUTION_AUDIO_DAILY_INTERVAL_MS` | Intervalo scheduler self-hosted (default 86400000) |
| `EVOLUTION_AUDIO_DAILY_INTERVAL_SEC` | Loop shell legado (default 86400) |

## Workflow do agente (heartbeat)

1. Consultar última corrida: `EvolutionAudioDailyRun` (Prisma) ou `test-fixtures/evolution-audio-daily-last-run.json`.
2. Se falhou ou > 24 h sem corrida OK → investigar logs `feature: evolution-audio-daily`.
3. Forçar manualmente: `GET /api/cron/evolution-audio-daily-tests?force=1` com Bearer `CRON_SECRET`.

## Playwright (Safari + upload HTTP)

```bash
npx playwright install chromium webkit
E2E_TEST_EMAIL=… E2E_TEST_PASSWORD=… npm run test:evolution-audio-e2e-playwright
```

Relatório HTML: `test-fixtures/playwright-report/`

## Skills relacionadas

- Pipeline feature: [`evolucao-audio-longo-transcricao`](../evolucao-audio-longo-transcricao/SKILL.md)
- Pipeline geral: [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md)
- Assíncrono: [`docs/hybrid-audio-mvp.md`](../../../docs/hybrid-audio-mvp.md)

## Checklist pós-falha

- [ ] `CRON_SECRET` definida na Vercel?
- [ ] Kick após 202 nos logs?
- [ ] Jobs `QUEUED` > 30 min?
- [ ] Taxa `FAILED` 24 h subiu?
- [ ] `GEMINI_API_KEY` válida (passo #8)?
- [ ] Playwright: credenciais E2E válidas?

Detalhes SQL e exemplos: [`reference.md`](reference.md)
