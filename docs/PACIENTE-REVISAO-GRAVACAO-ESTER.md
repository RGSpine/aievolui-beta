# Revisão — páginas do paciente, gravações e Ester (nov/2026)

Diagnóstico + o que foi entregue nesta rodada. Complementa
[`SESSION-RECORDING-PLAN.md`](./SESSION-RECORDING-PLAN.md) (sessão 30–60 min do
profissional, ainda estacionada) e
[`B2C-MAPA-SAUDE-ROADMAP.md`](./B2C-MAPA-SAUDE-ROADMAP.md).

---

## 1. Diagnóstico do que existia

| Peça | Estado antes desta rodada |
|------|---------------------------|
| Gravar consulta (B2C, `/mapa-saude/captar`) | 6 min (`MAX_B2C_AUDIO_SECONDS = 360`), 12 MB, 1 POST síncrono |
| Relato falado (`/mapa-saude/relato`) | 10 min, 18 MB, transcrição literal |
| Check-in diário (água/sono/urina/Bristol/fezes/relógio) | Persistido, mas só como linha de texto no prompt |
| Consultas estruturadas (`ClinicalSummary.structured`) | OK — profissional, recomendações, atenção, orientações |
| Ester (chat do profissional) | Lê `Evolution`, `PatientExam`, `PatientMetric`; **não** lia consulta gravada nem check-in |
| Hierarquia de contexto | Inexistente — pilha por data com orçamento único de 42k |
| Evidência (PubMed/Perplexity) | `CLINICAL_CHAT_EVIDENCE_PROVIDER=hybrid` já ativo |

Três problemas estruturais: (a) Ester cega à gravação B2C; (b) contexto sem
prioridade explícita — o corte por orçamento derrubava o bloco que chegou por
último, não o menos importante; (c) transcrição monolítica, que tornava o teto
de 6 min uma necessidade técnica disfarçada de limite de produto.

## 2. Tempo de gravação — por que 6 min e o que mudou

| Camada | Antes | Agora |
|--------|-------|-------|
| Teto de produto (B2C) | 6 min | **40 min** |
| Tamanho do arquivo | 12 MB | **25 MB** (~11 min de Opus; a 40 min a UI orienta a dividir) |
| Transcrição no servidor | 1 chamada com o áudio inteiro | **janelas de ~2 MB (~6 min)** em paralelo limitado |
| `maxDuration` da rota B2C | 120 s | **300 s** |
| Relato falado | 10 min | 10 min (sem mudança) |

O limite que resta **não é do navegador**: Chrome Android e o PWA sustentam
gravação contínua por dezenas de minutos. O que aperta é (1) tempo de parede da
função serverless e (2) `MediaRecorder` reiniciar sozinho quando o sistema
recupera memória ou mata o processo em segundo plano.

## 3. Hierarquia de informação (T1–T8)

Ver [`src/lib/clinical-chat/context-hierarchy.ts`](../src/lib/clinical-chat/context-hierarchy.ts).
Cada bloco do prompt leva o tier e a data; o corte por orçamento respeita a
prioridade, não a ordem de chegada.

- **T1** prontuário assinado (evolução) → **T2** ficha/diagnóstico/métricas →
  **T3** exames da pasta → **T4** consulta gravada pelo paciente →
  **T5** relato do paciente → **T6** check-in diário → **T7** conversa →
  **T8** literatura.
- Reserva de ~70% do orçamento para T1–T4 antes de ceder espaço a T5–T8.
- Regras explícitas no system prompt: relato do paciente nunca vira achado
  clínico; em T4, orientação só vale quando vem do turno `[P:]`; métrica do
  check-in é aritmética sobre dado auto-declarado, nunca exame.
- Quando um tier é cortado, o modelo recebe um aviso de orçamento e deve dizer
  ao profissional o que ficou de fora. O aviso também vai no
  `metadata.contextDegradedTiers` da mensagem.

## 4. Voz do paciente nas gravações

A transcrição de consulta agora marca turnos: `[P:]` profissional,
`[A:]` paciente/acompanhante, `[?:]` indeterminado. O extrator recebe a regra
"recomendações e orientações vêm do `[P:]`" e o checkbox *"Tem acompanhante
falando"* aumenta o prompt para 3 vozes.

## 5. Matemática do dia a dia

[`src/lib/b2c/daily-health-metrics.ts`](../src/lib/b2c/daily-health-metrics.ts)
calcula, na janela de 7 dias: aderência hídrica (média vs meta de 2 L), dias
abaixo de metade da meta, sono médio e noites < 6 h, Bristol médio e dias
1–2 / 6–7, dias com urina escura/âmbar, cores de fezes a assinalar, atividade e
passos do relógio. O mesmo bloco alimenta Ester (T6) e o assistente do paciente.

## 6. Impacto na consulta de hoje

Gravar por `/mapa-saude` (perfil ativo do pai), marcar "tem acompanhante" se
for o caso, e deixar rodar. Com 20 min de áudio, o servidor processa em ~4
janelas; o resultado entra no mapa e, em seguida, no contexto T4 da Ester.

## 7. Relato estruturado por domínio (Fase 2)

[`src/lib/b2c/journal-domains.ts`](../src/lib/b2c/journal-domains.ts) —
extração **determinística** (sem LLM) de oito domínios do relato:

`hydration` · `nutrition` · `urine` · `stool` · `sleep` · `pain` · `medication` · `mood`

Três regras que o código garante:

1. **Nunca inventar medida.** «bebi água» → menciona o domínio, sem `ml`.
   «3 copos» → 750 ml marcado `confidence: "estimated"` (o modelo é instruído a
   não tratar como medição).
2. **Silêncio ≠ zero.** O bloco T5 diz explicitamente "Sem relato na janela
   (não é ausência de sintoma, é ausência de relato)".
3. **Declarado vence heurística.** Medida preenchida no formulário tem
   precedência sobre a leitura do texto livre.

Armazenamento: **coluna `HealthJournalEntry.domains Json?`** (migração
`20261118190000_journal_entry_domains`). O `body` guarda só o que o paciente
escreveu/falou. A linha `⚠ medidas declaradas: …` passou a ser **legado** —
continua sendo lida quando a coluna é `NULL` (registros anteriores), mas nada
novo é gravado assim.

| Função (`journal-structured.ts`) | Papel |
|---|---|
| `resolveJournalDomains({ body, domains })` | Precedência: coluna > marcador legado. Tolera JSON inválido. |
| `journalBodyForDisplay(entry)` | Texto de leitura + resumo das medidas, sem depender de onde a medida mora. |
| `backfillJournalDomains(deps)` | Lotes por `id`, idempotente, nunca sobrescreve coluna preenchida, não toca no `body`. |
| `composeJournalBody({ withMarker })` | `false` (padrão): medida vai só na coluna. |

Backfill: `npx tsx scripts/backfill-journal-domains.ts` (dry-run) → `--apply`.

UI: [`JournalDomainForm`](../src/components/b2c/JournalDomainForm.tsx) no painel
de relato — água por copos, refeições, cor da urina, Bristol + cor, horas e
qualidade do sono. Tudo opcional.

### Impacto no prompt

| Antes | Agora |
|-------|-------|
| Blob de texto, corte cego | Tendência por domínio + detalhe por relato + texto literal |
| `T5_journal` 4.500 chars | `T5_journal` **6.000** chars |
| Nenhuma regra sobre "sem relato" | Regra explícita no system prompt (profissional e paciente) |

Testes: `npm run test:b2c-journal-domains` (20 casos).

## 8. Gravação resiliente por chunks (Fase 1 — implementado)

Antes: os bytes ficavam **só em memória** (`chunksRef`). Android matando a aba =
consulta inteira perdida. Agora:

| Arquivo | Papel |
|---------|-------|
| `src/lib/recording-chunk-store.ts` | Backend OPFS → IndexedDB → memória. `createSession`, `appendChunk`, `assembleSession`, `prune` (24 h). |
| `src/lib/recording-assemble.ts` | Remonta e normaliza em **WAV PCM16 mono** (16 kHz, 8 kHz acima de 12 min) via `decodeAudioData`; fallback concatenação crua. |
| `AgendaAudioRecorder.tsx` | `ondataavailable` (1 s) → `appendChunk` imediato. Ao montar, lista sessões órfãs do **escopo** (`session` / `patient:<id>`) e mostra *Enviar essa gravação*. |
| `api/b2c/health-intake/chunk/route.ts` | Upload retomável: `409 + resume` por índice, `finalize` concatena + processa + apaga, `DELETE` descarta. `mode=bundle` aceita laudos no finalize. |

Lógica de tamanho: ≤ 8 MB → POST único (rota antiga); > 8 MB → chunks de
1,5 MB com barra de progresso. O áudio só é apagado do dispositivo **depois**
que `onAudioReady` resolve.

Limite honesto: granularidade de 1 s. Perde-se, no pior caso, ~1 s + o trecho
entre a última escrita e a morte da aba. Nunca a consulta inteira.

## 9. Diarização de falantes (Fase 3 — implementado)

**O erro que isto combate**: o modelo de áudio atribuía ao paciente a fala do
médico. «Tome esse remédio» virava *relato do paciente* em vez de orientação —
com consequência clínica direta no mapa.

### Camada 1 — determinística, sempre ligada

[`consultation-diarization.ts`](../src/lib/b2c/consultation-diarization.ts):

| Função | Papel |
|--------|-------|
| `parseTranscriptTurns` / `serializeTranscriptTurns` | Turnos tipados `P`/`A`/`?`; linha sem prefixo herda o papel anterior. |
| `flagImplausibleTurns` | Mesmo falante se instruindo («Tome…» após própria queixa) → rebaixa para `?`. Nunca corrige autoria. |
| `consolidateWindowRoles` | Consenso entre janelas: `?` herda o rótulo firme **só** se o texto parece continuação (minúscula ou ≤ 3 palavras). |
| `buildSpeakerMap` | Pistas lexicais (instrução em 2ª pessoa, perguntas clínicas, exames) + massa de fala → papel dominante e `confidence`. |
| `formatDiarizationBlock` | Bloco curto no prompt do extrator: regras de atribuição + comando de não atribuir `[?:]`. |

Sonda de continuidade: cada janela (menos a 1ª) reescuta **3 s** do fim da
anterior (`planAudioWindowsWithProbe`). Sem isso, uma orientação que começa no
fim de uma janela é rotulada sem contexto na seguinte.

### Camada 2 — diarização acústica real (opt-in)

[`consultation-diarization-remote.ts`](../src/lib/b2c/consultation-diarization-remote.ts)
+ núcleo puro [`...-remote-core.ts`](../src/lib/b2c/consultation-diarization-remote-core.ts).

```
STT_DIARIZATION_PROVIDER=deepgram   # ou openai
STT_DIARIZATION_API_KEY=...
STT_DIARIZATION_MODEL=nova-2        # opcional
```

Ausente ⇒ caminho Gemini intacto. Presente e falhando ⇒ `null`, log de warning
e fallback para Gemini — provedor externo nunca derruba uma consulta.
`segmentsToTurns` mapeia `SPEAKER_xx` por massa de fala e **inverte P↔A** se as
pistas linguísticas apontarem o contrário com confiança alta.

### Auditoria

`structured.speakerMap = { confidence, professional, patient, uncertain, professionalShare }`
vai junto do `ClinicalSummary` — dá para revisar depois por que uma frase virou
orientação. `speakerMapConfidence: "low"` no prompt ⇒ proibido atribuir autoria.

Testes: `npx vitest run tests/unit/consultation-diarization.test.ts` (16 casos).

## 10. Pendências conhecidas

- **Migração de schema** ✅ `domains Json?` (seção 7) — falta rodar
  `npm run db:migrate:deploy` + `npx tsx scripts/backfill-journal-domains.ts --apply`
  em produção.
- **Índice de relatos para RAG** (embeddings) — hoje o T5 é janela recente por
  orçamento; consultas de longo prazo exigem busca semântica.
- **Chunks no cliente** ✅ feito (seção 8) — resta deduplicação de reenvios
  quando dois envios do mesmo áudio chegam (hoje geram duas memórias).
- **Deduplicação** de consultas gravadas em duplicidade.
- **Diarização real** ✅ camada determinística + acústica opt-in (seção 9) —
  falta ligar um provedor STT (`STT_DIARIZATION_*`) e validar em consulta real
  com acompanhante.
- **Sessão longa do profissional** (30–60 min, ambiente) — segue estacionada
  em `SESSION-RECORDING-PLAN.md`.
- O `originalText` literal de cada consulta fica em `ClinicalSummary`; a Ester
  recebe a explicação estruturada dele (o literal pode chegar por análise sob
  demanda, como nos exames).
