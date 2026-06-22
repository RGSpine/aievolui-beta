# Referência — testes áudio evolução

## SQL jobs presos

```sql
SELECT id, status, created_at, started_at, error_message, user_id
FROM "EvolutionProcessingJob"
WHERE status IN ('QUEUED', 'PROCESSING')
  AND created_at < NOW() - INTERVAL '30 minutes'
ORDER BY created_at ASC
LIMIT 20;
```

## Kick worker manual (produção)

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  "$E2E_EVOLUTION_BASE_URL/api/cron/evolution-jobs"
```

## E2E completo com Gemini

```bash
RUN_GEMINI_E2E=1 E2E_TEST_EMAIL=pro@… npm run test:evolution-audio-e2e-staging
```

Nota: WAV silencioso 5 min pode falhar `technicalTranscription` — use `E2E_AUDIO_FIXTURE_PATH` (futuro) com áudio falado real.

## Cron sistema (alternativa ao loop npm)

```cron
0 6 * * * cd /path/aievolui-beta && npm run test:evolution-audio-daily >> /var/log/evolution-audio-daily.log 2>&1
```

## Métricas observabilidade (passo #10)

O script `check-evolution-audio-production-health.ts` reporta contagens 24 h:
`QUEUED`, `PROCESSING`, `SUCCEEDED`, `FAILED` e taxa de falha.

Alertar se:
- `QUEUED` + `PROCESSING` > 5 após horário comercial
- taxa falha > 20% com volume ≥ 10 jobs/dia
