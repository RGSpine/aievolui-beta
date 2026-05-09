---
name: clinical-document-generation
description: >-
  Documenta o pipeline de geracao de documentos clinicos por IA (solicitacao de
  exame, recibos, laudos, planos alimentares, atestados). Usar ao editar
  prompts em src/lib/clinical-document-types.ts, logica de geracao em
  src/app/actions/generated-documents.ts, layout do PDF, ou UI em
  src/app/dashboard/generate-document/page.tsx. Gatilhos: gerar documento,
  solicitacao de exame, recibo, laudo, atestado, plano alimentar, PDF clinico,
  buildClinicalDocumentPdf, generateClinicalDocument.
---

# Geracao de Documentos Clinicos (IA)

## Objetivo

Permitir que o profissional de saude gere documentos clinicos formatados (PDF) a partir de rascunho textual, audio e/ou anexos, usando IA generativa com **fidelidade ao rascunho** na etapa final.

## Pipeline completo

```
UI (page.tsx) -> Server Action (generateClinicalDocument)
  -> monta prompt (clinical-document-types.ts + userPrompt; rascunho soberano)
  -> Gemini 3.1-pro (generateContentSafe c/ timeout + retry) — saida ~literal do corpo
  -> sanitizeText (DOMPurify)
  -> buildClinicalDocumentPdf (jsPDF)
  -> upload Supabase Storage
  -> createAiGeneratedPatientExam (Prisma)
  -> sendGeneratedDocumentEmail (fire-and-forget, so se destinationEmail preenchido)
  -> retorno ao cliente (download + botoes)
```

## Modelo LLM

Definicoes centralizadas em `src/lib/gemini.ts` (`GEMINI_MODEL`, `GEMINI_FAST_MODEL`, env opcionais).

**Politica (Flash + Pro):** **Revisar com IA** chama `reviseClinicalDocumentDraft` (generated-documents.ts):
- **Pro** + inlineData: ha modelos de referencia (ate 2) para o tipo de documento.
- **Pro** so texto: rascunho **curto** (ate ~560 caracteres), **paciente** selecionado, tipo em `CLINICAL_DOCUMENT_TYPES_EVOLUTION_ASSIST`, **sem** modelos de referencia e **sem** blocos de merge (`--- Exames / anexos ---` / `--- Informações adicionais (áudio) ---`). A IA recebe ficha (nome, idade, diagnostico) e ate 12 evolucoes recentes; deve relacionar frase do utilizador (ex. pedido de exame por regiao) com queixa/diagnostico/evolucoes e **expandir** o texto-base sem inventar dados.
- **Flash**: revisao ortografica/gramatical quando o rascunho e longo, ou quando ha merge de audio/anexos, ou tipo RECIBO / sem paciente para assistencia, etc.

**Nunca** usar `gemini-2.0-flash` como default global.

| # | Capacidade (UI) | Modelo | Onde |
|---|---|---|---|
| 1 | Revisar com IA (com modelos de referencia) | **Pro** (`GEMINI_MODEL`) | `reviseClinicalDocumentDraft` |
| 2 | Revisar com IA (rascunho curto + evolucoes do paciente) | **Pro** (`GEMINI_MODEL`) | Idem; `getEvolutionAssistStructureHint` em clinical-document-types.ts |
| 3 | Revisar com IA (revisao leve, rascunho longo) | **Flash** (`GEMINI_FAST_MODEL`) | Idem |
| 4 | Acrescentar com **audio** (merge) | **Pro** (`GEMINI_MODEL`) | POST `/api/evolution` → `generateEvolution` (ai.ts) |
| 5 | **Anexar arquivos** (merge: capturas de pagamento, PDF, imagens) | **Pro** (`GEMINI_MODEL`) | Idem; `mergeMode` + visao: **STARTER ou PRO** (`canUseVisionInDocumentMerge` em plan-limits) |
| 6 | **Gerar documento** (corpo + ate 2 templates) | **Pro** (`GEMINI_MODEL`) | `generateClinicalDocument` |

**Detalhe do pedido HTTP** (FormData, auth, limites de corpo, `mergeMode`, ramos `promptWithAudio` / `promptDocumentFileMergeOnly`, etc.): ver skill [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md). As linhas **4** e **5** da tabela resumem **modelo (Pro) e ponto de entrada** na UI de documentos (`POST /api/evolution` → `generateEvolution`).

**E-mail de destino** na geracao e **opcional** (so descarga local se vazio).

**Pasta Exames/Documentos (paciente):** cartoes com botao **Baixar e abrir** (fetch + blob + nova guia + download) para melhor UX em mobile.

**Anexar arquivos (mobile):** em `EvolutionEnrichmentTools`, o seletor usa `<label htmlFor>` + `<input type="file" class="sr-only">` (evitar input invisivel sobreposto com `pointer-events-none`, que falha em Safari/iOS). `fileInputResetKey` incrementado apos cada escolha válida remonta o input. `accept` inclui MIME e extensões.

## Revisar com IA — enriquecimento por evolucoes (prioridade)

Ordem de decisao em `reviseClinicalDocumentDraft`:

1. Se existem **modelos de referencia** (templates) para o tipo → multimodal Pro com PDF/imagem; **nao** corre assistencia por evolucoes no mesmo pedido.
2. Se o texto ja contem secções de **audio ou anexos** processados (marcadores `---` acima) → **nao** obrigatorio garimpar evolucoes; Flash revisa texto.
3. Se rascunho **curto**, `patientId` valido, tipo em `CLINICAL_DOCUMENT_TYPES_EVOLUTION_ASSIST` (todos exceto **RECIBO**) → Pro le evolucoes + ficha e **expande** o rascunho alinhado ao tipo (pedido de exame, laudo, relatorio, etc.).
4. Caso contrario → Flash (gramatica, sem dados novos).

Constantes: `REVISE_SHORT_DRAFT_MAX_CHARS`, `EVOLUTION_ASSIST_*` em generated-documents.ts. UI envia `patientId` e `hasMergedAudioOrFileSections` (ou o servidor detecta marcadores no texto).

## Texto-base soberano (geracao final)

No momento de `generateClinicalDocument`, o conteudo do campo **Transcricao / texto-base** (`transcription` sanitizado) e **soberano** para o **corpo** do PDF:

- O sistema imprime **titulo do tipo** (ex.: RECIBO) e **rodape** (data, profissional, logo) via `buildClinicalDocumentPdf` — a IA **nao** deve duplicar nem alterar esses elementos no texto gerado.
- A IA deve **reproduzir o rascunho** com fidelidade: mesma ordem de ideias, nomes completos, documentos, valores, datas e formulação, permitindo **apenas** correcoes ortograficas/gramaticais minimas.
- E **proibido** reescrever por estilo (sinonimos, mudança de voz ativa/passiva, inverter quem "declara" vs "recebe", padronizar maiusculas arbitrariamente).
- **Modelos de referencia** (PDF/imagem): guia quando o rascunho e **incompleto**; se o rascunho ja for texto corrido completo (apos revisao com IA), **nao** substituir o teor pela estrutura do modelo.

Implementacao: `getClinicalDocumentPromptPack` (`commonBase` + tipo) e `userPrompt` em `generated-documents.ts` (bloco "RASCUNHO SOBERANO").

## Regras de formato do conteudo gerado

A IA recebe estas regras nos prompts (common em clinical-document-types.ts + userPrompt em generated-documents.ts):

0. **Texto-base soberano** — ver secção acima (prioridade sobre "estruturar" ou "emular modelo" quando o rascunho está completo).
1. **Sem markdown** -- proibido asteriscos, cerquilhas, hifens como bullet, crases triplas.
2. **Sem data no corpo** -- a data e inserida automaticamente no rodape do PDF pelo sistema.
3. **Sem bloco de assinatura** -- nome, conselho e numero do profissional ja constam no rodape do PDF.
4. **Sem saudacoes de encerramento** -- proibido "Atenciosamente", "Cordialmente", etc.
5. **Sem dados inventados** -- a IA nao deve criar informacoes clinicas que nao estejam no material fornecido.
6. **Diagnostico condicional** -- o diagnostico da ficha do paciente so e mencionado se for clinicamente relevante ao conteudo do documento. Se irrelevante, omite-se.
7. **Titulo do PDF alinhado ao dropdown** -- `pdfTitleForDocumentType` deve refletir o mesmo nome do tipo no menu (ex.: Pedido de Exame -> `PEDIDO DE EXAME`).
8. **Identificacao no corpo (IA), exceto Recibo** -- `buildClinicalDocumentPdf` nao adiciona blocos fixos PACIENTE, IDADE nem "CONTEUDO DO DOCUMENTO". Nos tipos com paciente, se o rascunho soberano já trouxer IDENTIFICACAO, mantê-la; senão seguir o pacote. Em **RECIBO**, o corpo segue o rascunho (pagador, valores, etc.); não forçar bloco "paciente" da ficha.
9. **Corpo apos o titulo** -- texto alinhado ao rascunho soberano, sem cabeçalhos extras do sistema.

## Layout do PDF (jsPDF)

```
+--------------------------------------+
|      PEDIDO DE EXAME                 |  <- centralizado, bold 16pt (igual ao label do menu)
|--------------------------------------|
|                                      |
| IDENTIFICACAO DO PACIENTE            |  <- gerado pela IA (omitido em RECIBO)
| Nome: ...                            |
| Idade: ...                           |
| (demais secoes do documento)         |  <- normal 10pt
|                                      |
|                                      |
| Data: DD/MM/AAAA                     |  <- 9pt, acima da linha
|--------------------------------------|
| Profissional responsavel:            |
| Nome: ...                            |
| Profissao: ...                       |
| CRM/CRO/...: ...                     |
| Local: ...                           |
| Contato: ...                         |
| E-mail: ...                          |
|                              [LOGO]  |  <- canto inferior direito
+--------------------------------------+
```

Pontos-chave:
- **NAO** ha blocos fixos gerados pelo sistema: PACIENTE, IDADE nem "CONTEUDO DO DOCUMENTO" (evita duplicar o que a IA ja escreve).
- A identificacao e **so** no texto da IA (formato IDENTIFICACAO DO PACIENTE), exceto **RECIBO**.
- A **data** fica no rodape, acima da linha divisoria, e NAO no cabecalho.
- O **diagnostico** NAO tem secao fixa; aparece apenas se a IA o incluir no corpo.
- O **logo** do profissional (se cadastrado) aparece no canto inferior direito.

## Diagnostico condicional

O diagnostico do paciente (patient.diagnosis) e passado ao prompt como contexto, com a instrucao explicita:

> "INCLUA APENAS se for clinicamente relevante ao conteudo do documento; caso contrario, omita completamente."

A IA decide se menciona ou nao. Nao ha secao fixa no PDF.

## Tipos de documento suportados

Definidos em src/lib/clinical-document-types.ts:

| Chave | Label (PT-BR) | Titulo no PDF |
|---|---|---|
| PEDIDO_EXAMES | Pedido de Exame | PEDIDO DE EXAME |
| RECIBO | Recibo | RECIBO |
| LAUDO | Laudo clinico | LAUDO / PARECER |
| PLANO_ALIMENTAR | Plano alimentar | PLANO ALIMENTAR |
| ATESTADO | Atestado | ATESTADO |
| DECLARACAO_COMPARECIMENTO | Declaracao de comparecimento | DECLARACAO DE COMPARECIMENTO |
| RELATORIO | Relatorio clinico | RELATORIO CLINICO |
| ENCAMINHAMENTO | Encaminhamento | ENCAMINHAMENTO |
| OUTRO | Outro documento | DOCUMENTO CLINICO |

IMPORTANTE: a chave interna permanece PEDIDO_EXAMES (compatibilidade Prisma/banco); o label no UI e o titulo no PDF sao "Pedido de Exame" / "PEDIDO DE EXAME".

## Modelos (templates) do utilizador

O utilizador pode fazer upload de PDFs/imagens como referencia de estilo:
- Armazenados no Supabase Storage (user-templates/)
- Registados no Prisma (UserDocumentTemplate)
- Enviados como inlineData ao Gemini junto com o prompt
- Limitados a 2 templates por chamada (os mais recentes)
- A IA adapta o estilo/estrutura mas NAO retreina -- e prompt injection de contexto visual

## Quotas e limites

| Plano | Documentos/mes | Upload manual (exames) |
|---|---|---|
| FREE | 5 | Nao |
| STARTER | Ilimitado | Nao |
| PRO | Ilimitado | Sim |

## Ficheiros sincronizados

1. src/lib/clinical-document-types.ts -- prompts por tipo + regras comuns
2. src/app/actions/generated-documents.ts -- geracao PDF, `reviseClinicalDocumentDraft`, templates
3. src/app/actions/ai.ts -- `generateEvolution` (merge + prompts documento/pagamento); mapa do fluxo em `.cursor/skills/nova-evolucao-audio-api/SKILL.md`
4. src/app/dashboard/generate-document/page.tsx -- UI; `EvolutionEnrichmentTools` ("Anexar arquivos")
5. src/lib/plan-limits.ts -- quotas e permissoes por plano
6. src/app/actions/patient-exams.ts -- createAiGeneratedPatientExam + listagem
7. src/lib/gemini.ts -- configuracao dos modelos e generateContentSafe

## Seguranca

- Inputs validados com Zod antes de qualquer logica
- Textos sanitizados com sanitizeText (DOMPurify) antes de gravar/inserir no PDF
- Rate limiting via checkRateLimit + DOCUMENT_GENERATION_RATE_LIMIT
- Upload de templates valida MIME type e tamanho maximo
- Filenames sanitizados para Supabase Storage (sem espacos, sem acentos)

## Skills relacionadas

- **Pipeline áudio + rota `/api/evolution`** (FormData, `mergeMode`, ramos de prompt, async/jobId, plan-limits): [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md). Esta skill é o "mapa mestre" do `generateEvolution` — referência obrigatória ao tocar nos itens **4** e **5** da tabela de modelos (merge por áudio / anexos).
- **Action items profissionais e handout do paciente** (artefactos JSON `professionalActions` / `patientHandout` produzidos no fluxo de áudio que alimenta o documento): [`evolution-professional-action-items`](../evolution-professional-action-items/SKILL.md).
- **Tópicos do caso na ficha do paciente** (independente, mas comparte limites de modelo Gemini): [`evolution-clinical-case-highlights`](../evolution-clinical-case-highlights/SKILL.md).
