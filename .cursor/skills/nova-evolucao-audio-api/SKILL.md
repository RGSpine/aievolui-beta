---
name: nova-evolucao-audio-api
description: >-
  Pipeline completo da Nova Evolução: gravação no browser, POST /api/evolution,
  generateEvolution (prompts Gemini, merge, só exames), limites de plano e
  artefactos JSON. Usar ao editar src/app/actions/ai.ts (generateEvolution),
  src/app/api/evolution/route.ts, src/app/dashboard/new-evolution/page.tsx,
  EvolutionEnrichmentTools, plan-limits de áudio, ou scripts de teste de áudio.
  Gatilhos: Nova Evolução, processAudio, evolution API, mergeMode, technicalTranscription,
  examsAnalysis, clinicalMeta, MediaRecorder, gravar evolução, FormData evolution.
---

# Nova Evolução — áudio, API e `generateEvolution`

> 🔗 **Caminho assíncrono (áudios longos):** o detalhamento do contrato HTTP `202 + jobId`, threshold (`EVOLUTION_ASYNC_AUDIO_THRESHOLD_*`), worker (`/api/cron/evolution-jobs`), `CRON_SECRET` e `kickEvolutionWorkerBestEffort` está em [`docs/hybrid-audio-mvp.md`](../../../docs/hybrid-audio-mvp.md). Esta skill cobre o pipeline ponta-a-ponta (síncrono + assíncrono); aquele documento aprofunda apenas o assíncrono.
>
> 🔗 **Sessão inteira 30–60 min (legado, não implementar):** skill [`gravar-sessao`](../gravar-sessao/SKILL.md) — palavra-chave `gravar sessão`; construir só com `ativar gravar sessão`.

## Objetivo

Documentar o fluxo **da gravação (ou exames) no cliente** até à **resposta JSON** da IA (evolução estruturada + artefactos), incluindo **limites de plano**, **rota API** e **prompts** centralizados em `generateEvolution`. Reduz regressões quando se toca em áudio, merge, visão por plano ou contrato JSON.

## Pipeline completo

```
[Dashboard] new-evolution/page.tsx
  -> MediaRecorder + (opcional) Web Speech API (pt-BR)
  -> timer = maxAudioMinutes * 60 (getMyPlanLimits / plan-limits)
  -> pausa / retomar / descartar / parar (processar)
  -> fetch POST /api/evolution (FormData: audio, examFiles, mergeMode, existingContent)

[API] src/app/api/evolution/route.ts
  -> auth Supabase + rate limit (AI_GENERATION_RATE_LIMIT)
  -> Zod EvolutionFormSchema (mergeMode, revisionMode, existingContent, …)
  -> áudio: MIME permitido, tamanho <= MAX_AUDIO_BYTES (40 MB)
  -> exames: MIME, MAX_EXAM_BYTES, MAX_EXAM_FILES; visão conforme plano
  -> generateEvolution(audioBase64, null, examFilesForAI, existingContent?, audioMimeType?)

[IA] src/app/actions/ai.ts — generateEvolution
  -> systemInstruction (humano vs vet, CID-10, datas, clinical tagger por profissão)
  -> ramo: promptWithAudio | promptExamsOnly | promptDocumentFileMergeOnly (+ mergeInstruction)
  -> Gemini (getGeminiModel + generateContentSafe / multimodal)
  -> parse JSON + parseAndSanitizeEvolutionArtifacts (src/lib/evolution-artifacts.ts)

[Cliente] resposta JSON -> estado review/form, reviewProfessionalActions, etc.
```

Persistência de evolução em PDF/paciente (`saveEvolution`, e-mail) é **fora** deste pipeline; tocar apenas se a alteração mudar o **contrato JSON** esperado pelo front.

## Sugestão financeira pelo catálogo dinâmico

Após `generateEvolution`, `runEvolutionFromPayload` carrega os serviços ativos do
tenant e cruza com a transcrição + `commercialCarePlan` (LLM e heurística).
Não existe treino por usuário e não há segunda chamada de IA só para financeiro.

### Contrato `commercialCarePlan` (áudio → Serviços/Fiscal + Consultório)

Campos (além de contratação/sessões): `paymentReceived`, `paymentMethod`
(`CASH|PIX|CARD|TRANSFER|OTHER`), `amountReais`, `sessionsAlreadyDone`.
Valor/Pix/pago **nunca** vão na narrativa clínica — só neste objeto.

`buildEnrichedFinancialServiceSuggestion` devolve `financialServiceSuggestion` com:
serviço do catálogo, PACKAGE/SINGLE, N sessões, `amountCents` (áudio ou default),
método de pagamento e se registrar entrada.

### Regras de gravação

- Correspondência ambígua → sem match (`catalogMissing`); lembrete em Serviços/Fiscal.
- A sugestão **nunca** grava sozinha: o profissional confirma no card da revisão.
- Confirmação → `createPatientPurchase` (`idempotencyKey: evolution-sale:{evolutionId}`),
  opcionalmente `registerIncomePayment` + `paymentMethod` (não hardcodar PIX) e
  `consumeFirstSessionAt` quando `thisVisitIsPlanSession`.
- `sessionsAlreadyDone > 1` é só hint na UI — **não** inventar datas em
  `preConsumedSessions`; baixas históricas ficam na aba Serviços/Fiscal.
- Evolução vinda da Agenda: a marcação tem precedência (sem segunda venda).
- Implementação: `src/lib/evolution-commercial-plan.ts`,
  `src/lib/evolution-service-suggestion.ts`, `src/lib/finance/portuguese-payment.ts`,
  `src/lib/evolution-hybrid.ts`, `new-evolution/page.tsx`,
  `createPatientPurchase` em `clinic-finances.ts`.

## Ficheiros-chave

| Área | Caminho |
|------|---------|
| UI principal gravação / estados | [`src/app/dashboard/new-evolution/page.tsx`](../../../src/app/dashboard/new-evolution/page.tsx) |
| Áudio adicional + anexos (formulário / gerar documento) | [`src/components/dashboard/EvolutionEnrichmentTools.tsx`](../../../src/components/dashboard/EvolutionEnrichmentTools.tsx) |
| Rota HTTP | [`src/app/api/evolution/route.ts`](../../../src/app/api/evolution/route.ts) |
| Worker cron (jobs assíncronos) | [`src/app/api/cron/evolution-jobs/route.ts`](../../../src/app/api/cron/evolution-jobs/route.ts) |
| Claim/exec job | [`src/lib/evolution-job-worker.ts`](../../../src/lib/evolution-job-worker.ts) |
| Polling browser | [`src/lib/evolution-async-client.ts`](../../../src/lib/evolution-async-client.ts) |
| Prompts + chamada modelo | [`src/app/actions/ai.ts`](../../../src/app/actions/ai.ts) — função **`generateEvolution`** |
| Limites por plano (min áudio, visão merge) | [`src/lib/plan-limits.ts`](../../../src/lib/plan-limits.ts) |
| MIME do gravador | [`src/lib/audio-recording-mime.ts`](../../../src/lib/audio-recording-mime.ts) |
| Contrato artefactos | [`src/lib/evolution-artifacts.ts`](../../../src/lib/evolution-artifacts.ts) |
| Modelos / fallbacks | [`src/lib/gemini.ts`](../../../src/lib/gemini.ts) |
| Teste áudio até limite STARTER + fumaça Gemini (opcional) | [`scripts/test-starter-audio-max-integrity.ts`](../../../scripts/test-starter-audio-max-integrity.ts), [`scripts/lib/load-env-cwd.ts`](../../../scripts/lib/load-env-cwd.ts), [`scripts/lib/silent-wav.ts`](../../../scripts/lib/silent-wav.ts) |

## Modos de `generateEvolution` (resumo)

- **Áudio** (`audioBase64` preenchido): prompt principal **`promptWithAudio`** — transcrição/correção + JSON com `technicalTranscription`, `examsAnalysis` se houver ficheiros na mesma ida, `clinicalMeta`, artefactos.
- **Só exames** (sem áudio, com anexos): **`promptExamsOnly`**.
- **Merge documento só anexos** (`isExamsOnly && isMergeMode && files`): **`promptDocumentFileMergeOnly`** — JSON mínimo; comentário no código sobre timeout/fiabilidade.
- **`mergeInstruction`**: quando `existingContent` vem preenchido (áudio ou exames adicionais ao texto já existente); regras de preservar / integrar / evitar redundância.
- **`clinicalContinuation`**: na Nova Evolução, ao escolher «Evoluir paciente já cadastrado», o cliente envia a última evolução (`buildClinicalContinuationExistingContent`, incluindo Pontos de Ação, Orientações e Medicamentos) com `mergeMode` + `clinicalContinuation`. A IA devolve **um** texto clínico integrado (só informação nova ou alterada), sem colar parágrafo e sem valor/pagamento. No cliente, `mergeClinicalContinuationArtifacts` conserva os artefactos anteriores que a IA não repetiu e atualiza dose/prazo quando ela trouxer versão nova. Documentos (`generate-document`) não enviam esta flag.
- **`revisionMode`** na rota: chama `reviseEvolutionContent` (texto digitado). **Também** deve devolver `professionalActions` / `patientHandout` (mesmo bloco `EVOLUTION_ARTEFACTOS_PROMPT_BLOCK` que o áudio). O cliente aplica via `applyEvolutionArtifactsFromApi` em `reviseWithAI`.

Nunca fazer **`JSON.stringify` de objetos com base64** no fluxo de evolução (comentário explícito em `ai.ts` — risco OOM / 413).

**Nunca** usar `gemini-2.0-flash` como default global. O modelo é resolvido por [`getGeminiModel`](../../../src/lib/gemini.ts) a partir de `GEMINI_MODEL` / `GEMINI_FAST_MODEL` (envs); a Nova Evolução roda em **Pro** por padrão e qualquer mudança de modelo passa por `src/lib/gemini.ts`, não por hard-code dentro de `generateEvolution`. Esta política é compartilhada com [`clinical-document-generation`](../clinical-document-generation/SKILL.md).

## System instruction vs prompt de utilizador

- **`systemInstruction`**: papel do assistente, **segurança humano vs veterinário**, **CID-10** (campo `diagnostico` + narrativa), **separação cabeçalho vs corpo** (sem IDENTIFICAÇÃO em `technicalTranscription`), **data de atendimento**, separação áudio vs `examsAnalysis`, bloco **`getClinicalTaggingInstruction(userProfession)`**.
- **Pós-processamento:** [`evolution-transcription-sanitize.ts`](../../../src/lib/evolution-transcription-sanitize.ts) remove título/identificação redundantes após parse JSON em `generateEvolution`.
- **Prompt de utilizador** (`promptWithAudio` / `promptExamsOnly` / …): tarefa concreta, **formato JSON obrigatório**, texto limpo sem Markdown, **`evolutionArtefactosPromptBlock`**.

### Extração estrita (obrigatória — áudio, anexos, continuação e Aprimorar com IA)

Canônico: [`clinical-strict-extraction-harness`](../clinical-strict-extraction-harness/SKILL.md).

- **Política:** `CLINICAL_STRICT_EXTRACTION_POLICY` entra no `systemInstruction` de `generateEvolution` e de `reviseEvolutionContent`.
  - Só o que foi dito, escrito ou está legível.
  - Termo técnico equivalente e CID-10 apenas para condição **nomeada**.
  - Siglas como ditas; nada de completar frase cortada.
  - Exames-only: diagnóstico e conduta só se **escritos no laudo**. Correlação exame↔áudio só se o áudio citou a hipótese.
- **Amostragem:** `clinicalGenerationConfig()` (temp 0, top-P 0.1) na chamada multimodal, nas 2 fases e na revisão; DeepSeek com `CLINICAL_DEEPSEEK_SAMPLING`.
- **Lacunas:**
  - O JSON pede `null` nativo. `applyClinicalGroundingHarness` → `normalizeLlmEvolutionCoreFields` converte `null`/“Não informado” em `""`, antes de `postProcessEvolutionTranscriptionFields`.
  - O cliente **não** envia “Diagnóstico: Não informado” na revisão; omite a linha.
- **Grounding:**
  - O prompt pede `termosLiterais`.
  - Na chamada única com áudio, `buildPromptWithAudio(true)` impõe a ORDEM OBRIGATÓRIA:
    - PASSO 1: `transcricaoLiteral`, palavra por palavra (`[inaudível]` no que não der para entender), como **primeiro** campo do JSON;
    - PASSO 2: redigir a evolução só a partir dessa transcrição.
  - `maxOutputTokens` 12288 com áudio; 8192 sem áudio.
  - Se a `transcricaoLiteral` tiver 40 ou mais caracteres, vira a fonte do grounding em modo `full`. Abaixo disso, cai em `collapse-only` contra `termosLiterais`. A transcrição é removida antes da resposta e nunca é persistida.
  - No modo `full`, `weakSentenceWarnings` também sinaliza (no máximo 3) frases com pouca cobertura de radicais na fonte.
  - JSON ausente ou inválido na chamada única com áudio → retry automático via 2 fases (`twoPhasePrompt`, sem o campo literal). O erro antigo só aparece se as duas falharem.
  - A revisão e as 2 fases auditam em modo `full`, contra o texto enviado ou a transcrição.
  - `groundingWarnings` vira toast via `notifyGroundingWarnings` na página.
- **Correção pós-salvamento:** na ficha do paciente, o lápis em cada evolução chama `updateEvolutionClinicalText` (zera `pdfUrl`). O resumo e os tópicos são corrigidos com `updatePatientClinicalReview` — ver [`evolution-clinical-case-highlights`](../evolution-clinical-case-highlights/SKILL.md).

O bloco de artefactos **deve manter-se alinhado** com a skill [`evolution-professional-action-items`](../evolution-professional-action-items/SKILL.md) (o próprio `ai.ts` referencia essa skill no comentário acima de `evolutionArtefactosPromptBlock`).

## Rota `/api/evolution` (comportamento a não quebrar)

- Autenticação obrigatória; `examFiles` + plano: **PRO** (`canAnalyzeImages`) ou **merge** com **STARTER+** (`canUseVisionInDocumentMerge`); caso contrário pode processar **só áudio** e ignorar exames (log), ou **403** se não houver áudio nem permissão.
- **`maxDuration`** e **`MAX_AUDIO_BYTES`** no ficheiro da rota — alinhar com `next.config` (`bodySizeLimit` / `proxyClientMaxBodySize`) ao subir limites.
- Áudio longo (threshold): **202 + jobId**; processamento em [`/api/cron/evolution-jobs`](../../../src/app/api/cron/evolution-jobs/route.ts) com **`CRON_SECRET`**; `GET /api/evolution/jobs/[jobId]` só lê estado (não dispara IA). Em produção Vercel **Hobby**, o cron em `vercel.json` é **1×/dia** (UTC); latência típica depende do **kick** (`kickEvolutionWorkerBestEffort`) após enfileirar.

## Segurança e validação

- Corpo da rota: validar com **Zod** antes da lógica (já em uso). Dados clínicos: não expor **service role** no cliente; ver regra global do projeto (`security-gold-standard`).

## Skills relacionadas

- **Áudio longo (>4 min, assíncrono, transcrição)**: [`evolucao-audio-longo-transcricao`](../evolucao-audio-longo-transcricao/SKILL.md)
- **Action items / handout**: [`evolution-professional-action-items`](../evolution-professional-action-items/SKILL.md)
- **Merge áudio na geração de documentos** (referência cruzada): [`clinical-document-generation`](../clinical-document-generation/SKILL.md) (secção que cita POST `/api/evolution` e `generateEvolution`)
- **Resumo paciente (outro fluxo)**: [`evolution-clinical-case-highlights`](../evolution-clinical-case-highlights/SKILL.md)

## Teste manual / CI leve

```bash
npm run test:audio-starter-max
# Opcional: RUN_GEMINI_SMOKE=1 (carrega .env; não use export GEMINI_API_KEY=... literal)
# Alias legado: npm run test:audio-15-starter
```

Gera WAV silencioso até ao `maxAudioMinutes` do STARTER em `plan-limits`, valida teto de ficheiro; fumaça Gemini opcional.

## Checklist ao alterar esta feature

1. Se mudar **JSON** ou chaves de artefactos → atualizar **`evolution-artifacts.ts`** e UI de revisão em `new-evolution`.
2. Se mudar **«Continuar da última» / copyLast** → transportar texto, formulário (queixa/diagnóstico/conduta), exames e `professionalActions` / `patientHandout` / `medicationsAndSupplements` / `clinicalMeta` via `evolution-copy-draft` (ver skill [`evolution-professional-action-items`](../evolution-professional-action-items/SKILL.md)); Pontos de Ação e Orientações **não** vão para o PDF; Medicamentos & Suplementos **sim** (secção destacada).
3. Se mudar **regras de merge ou CID** → rever **`systemInstruction`** e prompts em **`generateEvolution`**.
4. Se mudar **minutos de áudio por plano** → `plan-limits.ts` + UI timer (`maxAudioSeconds`).
5. Se mudar **limites de upload** → `route.ts` + `next.config` + mensagens de erro.
6. Atualizar **esta skill** se o diagrama ou ficheiros-chave mudarem.

## Skills relacionadas

- Hub paciente (agenda ↔ financeiro ↔ evolução ↔ chat): [`patient-cross-feature-hub`](../patient-cross-feature-hub/SKILL.md)
- Evolução a partir do slot: `docs/AGENDA-FASE-1-EVOLUIR-DO-SLOT.md`
