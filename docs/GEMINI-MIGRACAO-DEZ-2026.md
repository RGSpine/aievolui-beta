# Migração Gemini — 01/12/2026

> **Status:** código migrado. Falta atualizar as variáveis de ambiente
> (Vercel + `.env` local) — ver checklist no fim. O código **já ignora** IDs
> desligados vindos da env, então a atualização é para limpar os logs.

## O que aconteceu

O Google desligou `gemini-2.5-pro` e `gemini-2.5-flash` em **01/12/2026**
([página oficial de depreciações](https://ai.google.dev/gemini-api/docs/deprecations)).
A partir dessa data, os endpoints antigos **não desaparecem**: eles passam a
rotear automaticamente para o substituto e a cobrar as tarifas dele.

| Modelo antigo | Substituto oficial | Roteamento automático |
|---|---|---|
| `gemini-2.5-pro` | `gemini-3.8-flash` | sim (desde 01/12/2026) |
| `gemini-2.5-flash` | `gemini-3.5-flash-lite` | sim (desde 01/12/2026) |
| `gemini-2.0-flash` | `gemini-3.6-flash` | não (desligado em 01/06/2026 → 404) |

O SDK 0.24.1 (`@google/generative-ai`) usa `v1beta`; **não** é preciso trocar para
`@google/genai`: o `generateContent` segue suportado e os IDs novos funcionam.

Confirmado em teste real com a chave do projeto:

```
[gemini-2.5-pro]   HTTP 200 · modelVersion = gemini-3.8-flash
[gemini-2.5-flash] HTTP 200 · modelVersion = gemini-3.5-flash-lite
```

## O que mudou no código (`src/lib/gemini.ts`)

| Papel | Antes | Depois |
|---|---|---|
| `GEMINI_MODEL` (avançado — estruturar evolução, documentos, métricas) | `gemini-2.5-pro` | **`gemini-3.8-flash`** |
| `GEMINI_FAST_MODEL` (econômico — transcrição, revisão, resumos) | `gemini-2.5-flash` | **`gemini-3.5-flash-lite`** |
| Fallbacks multimodais | `2.5-pro`, `2.5-flash` | `3.8-flash`, `3.6-flash`, `3.5-flash-lite` |
| Áudio (evolução, B2C, financeiro) | flash → pro | `3.5-flash-lite` → `3.8-flash` |
| Merge de documentos (anexos) | flash | `3.5-flash-lite` → `3.8-flash` |

Além dos IDs:

1. **Nenhum ID desligado entra em cadeia, nem via env.** `DEPRECATED_GEMINI_MODEL_IDS`
   cobre 2.0/2.5-pro/2.5-flash e previews desligados. Se `GEMINI_MODEL=gemini-2.5-pro`
   vier da env, o módulo loga um `warn` e usa o substituto oficial.
2. **Log de qual modelo respondeu.** `generateContentSafeWithModelFallback`
   devolve `responseModel` (do `modelVersion` da resposta da API) e loga
   `[Gemini] gerado por …`. A evolução (`ai.ts`) e o pipeline 2 fases
   (`evolution-llm-fallback.ts`) registram `responseModel` no logger.
3. **Overrides por env continuam valendo** (`GEMINI_MODEL`, `GEMINI_FAST_MODEL`,
   `GEMINI_MULTIMODAL_FALLBACKS`, `GEMINI_DOCUMENT_MERGE_MODEL`).

## Parâmetros: o que foi verificado

A API `generateContent` (v1beta) continua suportada e os parâmetros usados pelo
app não mudaram de nome. Verificado ponta a ponta com a chave real, nos dois
modelos novos:

- `generationConfig.responseMimeType: "application/json"`
- `temperature` / `topP` (usados por `clinicalGenerationConfig`)
- `maxOutputTokens`
- áudio/imagem/PDF via `inlineData`

Resultado: **HTTP 200** nos dois. O app também **não** usa `thinkingConfig`,
`responseSchema`, `stopSequences` nem `candidateCount`.

> `topK` está depreciado no SDK do Gemini; o app não o usa (o `topK` que aparece
> em `history-retrieval-query.ts` é busca por similaridade, não parâmetro de LLM).

## Fluxos verificados

- **Evolução por áudio (curto):** `generateEvolution` → `getAudioMultimodalModelIds()`
  (econômico primeiro) → fallback em cadeia → 2 fases (transcrever → estruturar) se
  estourar timeout/overload.
- **Evolução por áudio (longo / assíncrono):** enqueue → cron/alvo
  `/api/cron/evolution-jobs` → `processEvolutionJobById` → `runEvolutionFromPayload`
  (mesmo caminho de IA). O cron não tem um ID de modelo próprio.

## Checklist de operação (ação manual)

- [ ] **Vercel → Settings → Environment Variables (Production + Preview)**
  - `GEMINI_MODEL=gemini-3.8-flash` (ou remover a variável — o default já é esse)
  - `GEMINI_FAST_MODEL=gemini-3.5-flash-lite` (ou remover)
  - `GEMINI_MULTIMODAL_FALLBACKS` → remover, ou `gemini-3.5-flash-lite,gemini-3.6-flash`
  - `GEMINI_DOCUMENT_MERGE_MODEL` → remover, ou `gemini-3.5-flash-lite`
- [ ] **`.env` local** (mesmos valores).
- [ ] Smoke real: `GEMINI_LIVE_TEST=1 node --require ./scripts/shims/register-server-only.cjs --import tsx --test tests/unit/gemini-models.test.ts`
- [ ] Smoke manual: gerar uma evolução a partir de um áudio curto.

Sem esse passo o app continua funcionando (o módulo resolve os IDs), mas cada
deploy emite `[Gemini] GEMINI_MODEL="gemini-2.5-pro" foi desligado…` no log.

## Evidência de execução (09/12/2026)

`scripts/smoke/gemini-audio-path.e2e.mts` (WAV local, mesmo código de produção):

```
GEMINI_MODEL=gemini-3.8-flash GEMINI_FAST_MODEL=gemini-3.5-flash-lite
cadeia multimodal: gemini-3.5-flash-lite → gemini-3.8-flash → gemini-3.6-flash
1. transcrição de áudio inline (fase 1)  → gemini-3.5-flash-lite, 3.8 s
2. fallback multimodal (áudio + imagem)  → modelVersion gemini-3.5-flash-lite
3. estruturação JSON (fase 2 real)       → DeepSeek ok; contrato validado
```

- Prova de roteamento: `POST .../models/gemini-2.5-pro:generateContent` devolve
  `modelVersion: "gemini-3.8-flash"`; `gemini-2.5-flash` → `gemini-3.5-flash-lite`.
  `gemini-2.0-flash*` devolve **404** (não usar).
- `GEMINI_LIVE_TEST=1` em `tests/unit/gemini-models.test.ts`: 10/10.
- Limitação encontrada: o TTS do AI Studio (`gemini-3.8-flash-tts`) esgota a cota
  gratuita rápido (HTTP 429) — por isso o smoke usa WAV local.

> Observação sobre `responseMimeType`: hoje só é usado no caminho single-shot e
> **apenas se** `GEMINI_EVOLUTION_JSON_MIME=1`. O pipeline de 2 fases (o preferido
> para áudio) usa prompt puro + `parseEvolutionJson`. Se ligar `responseMimeType`
> sem instruir o shape completo, o modelo devolve um JSON genérico
> (`identificacao/subjetivo/objetivo/...`) — o parser tolera, mas não ligue a flag
> sem revisar o prompt do caminho em questão.
