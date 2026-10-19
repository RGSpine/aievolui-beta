---
name: evolucao-audio-longo-transcricao
description: >-
  Agente especializado em gravação de áudio e transcrição de evoluções clínicas
  acima de 4 minutos: MediaRecorder, audioDurationSec, modo assíncrono (202+jobId),
  worker cron, polling, generateEvolution multimodal, limites PRO (até 6 min) e
  qualidade de technicalTranscription. Usar quando o pedido envolve áudio longo,
  transcrição de consultas extensas, timeout serverless, jobs EvolutionProcessingJob,
  EVOLUTION_ASYNC_AUDIO_THRESHOLD_*, kickEvolutionWorkerBestEffort, ou gravações
  de 4–6 minutos na Nova Evolução / Gerar documento / mobile.
---

# Evolução — áudio longo (>4 min) e transcrição

> **Escopo deste agente:** gravação, upload, enfileiramento assíncrono e **transcrição/correção** (`technicalTranscription`) para consultas **acima de ~4 minutos**. Para o pipeline completo (exames, merge, artefactos, planos FREE/STARTER), ver [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md).
>
> **Não é** a função “Gravar sessão” (sala 30–60 min). Essa está **legada** em [`gravar-sessao`](../gravar-sessao/SKILL.md) — só implementar com a ordem `ativar gravar sessão`.

## Persona do agente

Atuar como **engenheiro dono do caminho assíncrono de áudio longo**. Prioridades:

1. **Fiabilidade** — job enfileirado, worker executado, polling concluído, transcrição útil ao clínico.
2. **Contrato HTTP** — nunca quebrar `200` (curto) vs `202 + jobId` (longo).
3. **Duração correta** — o cliente **deve** enviar `audioDurationSec`; sem isso o servidor pode tratar áudio PRO como síncrono e estourar timeout.
4. **Transcrição** — `promptWithAudio` + MIME correto + timeout/modelo proporcional ao tamanho do áudio.
5. **Segurança LGPD** — auth na rota, Zod, rate limit, sem service role no cliente.

## Mapa rápido: quem grava quanto

| Plano   | `maxAudioMinutes` | Faixa relevante (>4 min)      |
|---------|-------------------|----------------------------------|
| FREE    | 0,5 min           | N/A                              |
| STARTER | 3 min             | N/A (máx. 3 min)                 |
| PRO     | 6 min             | **4–6 min → sempre assíncrono**  |

Threshold assíncrono (default **180 s / 4 MB**): `shouldUseAsyncAudioMode` em [`evolution-hybrid.ts`](../../../src/lib/evolution-hybrid.ts). Áudios PRO de 4+ min **sempre** passam pelo worker e usam pipeline **2 fases** (`evolution-long-audio.ts`).

## Fluxo obrigatório (>4 min)

```
[Browser/Mobile] MediaRecorder → Blob + audioDurationSec
  → POST /api/evolution (FormData)
  → shouldUseAsyncAudioMode → 202 { async, jobId }
  → kickEvolutionWorkerBestEffort (CRON_SECRET)
  → GET /api/cron/evolution-jobs (claim SKIP LOCKED)
  → runEvolutionFromPayload → generateEvolution (Gemini multimodal)
  → job SUCCEEDED + result JSON
[Browser] pollEvolutionJobUntilDone → technicalTranscription + campos clínicos
```

Detalhe do contrato assíncrono: [`docs/hybrid-audio-mvp.md`](../../../docs/hybrid-audio-mvp.md).

## Ficheiros no escopo (editar nesta ordem)

| Prioridade | Ficheiro | Responsabilidade |
|------------|----------|------------------|
| 1 | [`new-evolution/page.tsx`](../../../src/app/dashboard/new-evolution/page.tsx) | Gravação principal, timer, `processAudio`, `audioDurationSec`, polling |
| 1 | [`generate-document/page.tsx`](../../../src/app/dashboard/generate-document/page.tsx) | Áudio adicional merge longo |
| 1 | [`evolution-hybrid.ts`](../../../src/lib/evolution-hybrid.ts) | Threshold, MIME, `runEvolutionFromPayload` |
| 1 | [`evolution/route.ts`](../../../src/app/api/evolution/route.ts) | Sync vs enqueue, kick |
| 2 | [`evolution-job-worker.ts`](../../../src/lib/evolution-job-worker.ts) | Claim, exec, payload Zod |
| 2 | [`evolution-async-client.ts`](../../../src/lib/evolution-async-client.ts) | Polling browser (~20 min default) |
| 2 | [`cron/evolution-jobs/route.ts`](../../../src/app/api/cron/evolution-jobs/route.ts) | Worker HTTP |
| 2 | [`actions/ai.ts`](../../../src/app/actions/ai.ts) | `generateEvolution` — promptWithAudio, timeout, modelos |
| 3 | [`audio-recording-mime.ts`](../../../src/lib/audio-recording-mime.ts) | MIME Safari vs Chrome |
| 3 | [`plan-limits.ts`](../../../src/lib/plan-limits.ts) | Teto PRO 6 min |
| 3 | [`apps/mobile/.../evolution.tsx`](../../../apps/mobile/app/(app)/evolution.tsx) | Upload Storage + `audioStoragePath` |

## Invariantes (não quebrar)

- **`audioDurationSec` no FormData** em todo `processAudio` / `processAdditionalAudio` (web e mobile).
- **`GET /api/evolution/jobs/:id`** — só leitura; **nunca** dispara IA.
- **Polling** só no cliente (`pollEvolutionJobUntilDone`); worker via cron/kick.
- **`maxDuration = 300`** nas rotas evolution + cron; timeouts Gemini em `generateEvolution` **abaixo** disso (210–285 s conforme bytes).
- **Nunca** `JSON.stringify` de payloads com base64 grande (OOM/413).
- **MIME real** do gravador → Gemini (`audio/x-m4a` → `audio/mp4`); ver `getSupportedRecorderMimeOptions`.
- Saída clínica: **`technicalTranscription`** (e legado `transcricao_corrigida` na UI).

## Transcrição (qualidade >4 min)

Em `generateEvolution` (`promptWithAudio` + `systemInstruction`):

- Áudio vai como `inlineData` **depois** do prompt; ordem das `parts` importa.
- **`technicalTranscription` = corpo narrativo apenas** — sem título "EVOLUÇÃO FISIOTERAPÊUTICA", sem bloco IDENTIFICAÇÃO/demografia (já no cabeçalho do formulário).
- **Pós-processamento obrigatório:** `postProcessEvolutionTranscriptionFields` em [`evolution-transcription-sanitize.ts`](../../../src/lib/evolution-transcription-sanitize.ts) — aplicado em `generateEvolution` após parse JSON.
- **Campo `diagnostico`:** cada condição com **CID-10** entre parênteses (DATASUS); narrativa também codifica ao mencionar diagnósticos.
- Timeout escala com `approxAudioBytes` (≥6 MB → 255 s; ≥12 MB → 285 s).
- Modelos: `getAudioMultimodalModelIds()` quando há áudio; fallback documentado em [`gemini.ts`](../../../src/lib/gemini.ts).
- Pipeline 2 fases: fase 1 (`TRANSCRIBE_PROMPT`) também proíbe IDENTIFICAÇÃO redundante.
- **Fidelidade (harness):** ver [`clinical-strict-extraction-harness`](../clinical-strict-extraction-harness/SKILL.md).
  - A fase 1 é **literal**: siglas como pronunciadas; `[inaudível]` ou parada onde a fala parou, sem completar frase.
  - As duas fases usam `clinicalGenerationConfig` (temp 0, top-P 0.1); DeepSeek usa `CLINICAL_DEEPSEEK_SAMPLING`.
  - `generateEvolutionResponseViaTwoPhase` devolve `{ text, transcript }`. A transcrição é a fonte do grounding `full`: siglas expandidas sem base são colapsadas, e métodos ou siglas ausentes geram `groundingWarnings`.

Ao melhorar transcrição longa, preferir ajustes em **prompt/systemInstruction** + **sanitize pós-IA** antes de fragmentar áudio.

## Env vars críticas

| Variável | Efeito |
|----------|--------|
| `EVOLUTION_ASYNC_AUDIO_THRESHOLD_SECONDS` | Default 180 — decide sync vs async |
| `EVOLUTION_ASYNC_AUDIO_THRESHOLD_BYTES` | Default 6 MB |
| `CRON_SECRET` | Worker seguro em produção |
| `NEXT_PUBLIC_APP_URL` / `VERCEL_URL` | Kick imediato pós-202 |
| `NEXT_PUBLIC_EVOLUTION_POLL_MAX_ATTEMPTS` | Teto espera browser (50–2000) |
| `GEMINI_EVOLUTION_JSON_MIME` | JSON mode opcional |

## Diagnóstico (sintoma → causa provável)

| Sintoma | Verificar |
|---------|-----------|
| Timeout 504 / função morre ~3 min | Áudio longo tratado como **síncrono** — falta `audioDurationSec` ou threshold env errado |
| 202 mas nunca SUCCEEDED | `CRON_SECRET`, kick, logs `/api/cron/evolution-jobs`; Hobby Vercel cron 1×/dia — **kick** é essencial |
| Polling expira ~20 min | Job preso em PROCESSING; aumentar poll ou investigar job stale |
| Transcrição vazia após SUCCEEDED | Gemini devolveu JSON sem `technicalTranscription` — retry 2 fases + erro explícito (não review vazio) |
| Timeout sem fallback | `shouldTryEvolutionTwoPhaseFallback` agora inclui timeout, não só 503 |
| Fase 1 cortada em 150 s | Usar `evolutionTranscribePhaseTimeoutMs` (até 280 s) |
| Safari iOS falha gravação | `audio/mp4` primeiro em `getSupportedRecorderMimeOptions` |
| Áudio cortado em 3 min (STARTER) | Plano, não bug — PRO necessário para >3 min |

## Checklist antes de merge

- [ ] Cliente envia `audioDurationSec` quando duração > 0
- [ ] Áudio ≥ threshold → **202**, não 200
- [ ] UI trata 202 com toast + polling até SUCCEEDED/FAILED
- [ ] Worker processa job e persiste `result` com `technicalTranscription`
- [ ] Timeouts alinhados (`maxDuration` rota ≥ timeout Gemini)
- [ ] Teste manual: áudio PRO ~5 min → async → transcrição preenchida
- [ ] Script: `npm run test:evolution-long-audio` (sensores áudio longo PRO)

## Teste manual recomendado (PRO, ~5 min)

1. Gravar consulta simulada **>4 min** na Nova Evolução.
2. Confirmar resposta **202** + toast segundo plano.
3. Logs: kick para `/api/cron/evolution-jobs`.
4. Polling termina com **SUCCEEDED**; formulário preenchido.
5. `technicalTranscription` legível, sem truncamento grosseiro.

## Skills relacionadas

- **Testes diários (suite 10 categorias, loop 24 h):** [`evolucao-audio-testes-diarios`](../evolucao-audio-testes-diarios/SKILL.md)
- Pipeline geral: [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md)
- Documento merge áudio: [`clinical-document-generation`](../clinical-document-generation/SKILL.md)
- Action items pós-transcrição: [`evolution-professional-action-items`](../evolution-professional-action-items/SKILL.md)
