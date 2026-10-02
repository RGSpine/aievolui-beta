# MVP Híbrido de Áudio Longo + Fase 2 (worker)

> 🔗 **Pipeline completo de Nova Evolução (síncrono + assíncrono):** ver a skill [`.cursor/skills/nova-evolucao-audio-api/SKILL.md`](../.cursor/skills/nova-evolucao-audio-api/SKILL.md), que cobre `generateEvolution`, prompts Gemini, merge, artefatos e limites de plano. Este documento aprofunda **apenas o caminho assíncrono** (threshold, `202 + jobId`, worker, kick).
>
> 🔗 **Sessão inteira 30–60 min (legado):** [`SESSION-RECORDING-PLAN.md`](./SESSION-RECORDING-PLAN.md) e skill `gravar-sessao`. Palavra-chave `gravar sessão`; implementar só com `ativar gravar sessão`.

## Objetivo

Manter o fluxo **síncrono** para áudios curtos e **enfileirar** áudios longos, processados por um **worker em background**, sem depender do polling do cliente para **iniciar** o processamento.

## Regras de decisão (threshold)

- Áudio curto: permanece síncrono (`POST /api/evolution` retorna **200** com resultado final).
- Áudio longo: **enfileiramento** (`POST /api/evolution` retorna **202** com `jobId`).

Threshold configurável por env:

- `EVOLUTION_ASYNC_AUDIO_THRESHOLD_SECONDS` (default `180`)
- `EVOLUTION_ASYNC_AUDIO_THRESHOLD_BYTES` (default `4194304` ~ 4 MB)

## Variáveis de ambiente (Fase 2)

- **`CRON_SECRET`** (servidor): obrigatória para o worker seguro em produção.
  - A rota `GET /api/cron/evolution-jobs` exige header `Authorization: Bearer <CRON_SECRET>`.
  - Na Vercel, configurar o mesmo valor em *Environment Variables*; o Cron envia esse header automaticamente quando `CRON_SECRET` está definido no projeto.
- **`NEXT_PUBLIC_APP_URL`** ou **`VERCEL_URL`**: usados pelo **`kickEvolutionWorkerBestEffort`** após `202`, para disparar o worker sem esperar o próximo minuto do cron (opcional mas recomendado).

## Arquivos realmente envolvidos

### MVP + Fase 2

- `prisma/schema.prisma` — model `EvolutionProcessingJob`
- `prisma/migrations/20260501170000_evolution_processing_job/migration.sql`
- `src/lib/evolution-hybrid.ts` — threshold + `runEvolutionFromPayload` + `resolveEvolutionAudioForProcessing`
- `src/lib/uploads/direct-upload.ts` — signed URL + download server-side
- `src/lib/uploads/direct-upload-client.ts` — upload browser → Storage (web)
- `src/app/api/uploads/sign/route.ts` — sign URL sessão cookie (dashboard web)
- `src/app/api/v1/uploads/sign/route.ts` — sign URL mobile/API v1
- `src/lib/evolution-job-worker.ts` — claim `SKIP LOCKED`, execução do job, kick opcional
- `src/lib/evolution-async-client.ts` — polling só no browser
- `src/app/api/evolution/route.ts` — síncrono vs `202`, kick após enqueue
- `src/app/api/evolution/jobs/[jobId]/route.ts` — **somente leitura** de estado/resultado
- `src/app/api/cron/evolution-jobs/route.ts` — worker (cron ou chamada manual)
- `src/app/dashboard/new-evolution/page.tsx` — upload Storage + `audioStoragePath`, `202`, polling
- `src/app/dashboard/generate-document/page.tsx` — merge por áudio longo + polling
- `vercel.json` — cron **1× por dia** (`0 0 * * *`, UTC) para cumprir Vercel Hobby; processamento rápido normal via **kick** (`kickEvolutionWorkerBestEffort`) após `202`

## Contrato HTTP

### Submit (`POST /api/evolution`)

- **200**: resultado final síncrono (formato atual)
- **202**: `{ async: true, jobId, status, createdAt }`

Áudio longo (web/mobile): cliente envia `audioStoragePath` + `audioSizeBytes` + `audioDurationSec` após PUT ao Storage. O handler **não** descarrega nem converte para base64 antes do **202** — o job guarda só o path (~KB). O worker descarrega, transcreve e apaga o objeto (LGPD).

### Poll (`GET /api/evolution/jobs/:jobId`)

Somente leitura:

- `{ status: "QUEUED" | "PROCESSING", startedAt?, createdAt? }`
- `{ status: "SUCCEEDED", result, finishedAt? }`
- `{ status: "FAILED", error, finishedAt? }`

### Worker (`GET /api/cron/evolution-jobs`)

- Header: `Authorization: Bearer <CRON_SECRET>`
- Resposta típica: `{ ok: true, processed: 0 | 1, jobId? }`
- Claim atómico: um job `QUEUED` por invocação (evita corrida entre instâncias).

## Limitações assumidas

- Jobs `PROCESSING` interrompidos a meio podem ficar presos até tratamento futuro (retry/TTL).
- Um job pesado pode ocupar até `maxDuration` da função serverless.

## Teste manual rápido

1. Áudio curto → resposta **200**, UI preenche na hora.
2. Áudio acima do threshold → **202**, toast “segundo plano”, polling até **SUCCEEDED**.
3. Worker: após **202**, o servidor deve **kick** para `/api/cron/evolution-jobs`; confirma em logs ou invoca manualmente com `Bearer`. Em Hobby o cron Vercel só corre **1×/dia** — não uses só o cron para validar latência.
