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

**Politica (2 Flash + 3 Pro):** Flash para revisao **so texto**; Pro para multimodal. **Revisar com IA** chama `reviseClinicalDocumentDraft`: com modelos de referencia (ate 2) usa **Pro** + inlineData; sem modelos usa **Flash**. **Nunca** usar `gemini-2.0-flash` como default.

| # | Capacidade (UI) | Modelo | Onde |
|---|---|---|---|
| 1 | Revisar com IA (com modelos de referencia) | **gemini-3.1-pro-preview** | `reviseClinicalDocumentDraft` (generated-documents.ts) |
| 2 | Revisar com IA (sem modelos) | **gemini-2.5-flash** | Idem |
| 3 | Acrescentar com **audio** (merge) | **gemini-3.1-pro-preview** | POST `/api/evolution` → `generateEvolution` (ai.ts) |
| 4 | **Anexar arquivos** (merge: capturas de pagamento, PDF, imagens) | **gemini-3.1-pro-preview** | Idem; `mergeMode` + visao: **STARTER ou PRO** (`canUseVisionInDocumentMerge` em plan-limits); evolucao sem merge continua **PRO** para exames sozinhos |
| 5 | **Gerar documento** (corpo + ate 2 templates) | **gemini-3.1-pro-preview** | `generateClinicalDocument` |

**E-mail de destino** na geracao e **opcional** (so descarga local se vazio).

**Pasta Exames/Documentos (paciente):** cartoes com botao **Baixar e abrir** (fetch + blob + nova guia + download) para melhor UX em mobile.

**Anexar arquivos (mobile):** em `EvolutionEnrichmentTools`, o seletor usa `<label htmlFor>` + `<input type="file" class="sr-only">` (evitar input invisivel sobreposto com `pointer-events-none`, que falha em Safari/iOS). `fileInputResetKey` incrementado apos cada escolha válida remonta o input. `accept` inclui MIME e extensões.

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
8. **Identificacao no corpo (servidor), exceto Recibo** -- apos a resposta da IA, `generateClinicalDocument` prefixa `IDENTIFICACAO DO PACIENTE` com nome e idade da ficha (`withCanonicalPatientIdentification`), removendo um bloco igual gerado pelo modelo para evitar duplicar. A IA e instruida a **nao** incluir esse bloco no output. **RECIBO** nao recebe prefixo nem dados de paciente da ficha no corpo.
9. **Anexos na UI** -- ao escolher ficheiros, copiar `Array.from(input.files)` **antes** de `input.value = ""`; se `Array.from` correr dentro do callback de `setState`, o FileList pode ja estar vazio (toast "0 ficheiros", lista vazia, sem Processar).
10. **Corpo apos o titulo** -- texto alinhado ao rascunho soberano; titulo do tipo + bloco de identificacao (quando aplicavel) + corpo + rodape automatico.

## Layout do PDF (jsPDF)

```
+--------------------------------------+
|      PEDIDO DE EXAME                 |  <- centralizado, bold 16pt (igual ao label do menu)
|--------------------------------------|
|                                      |
| IDENTIFICACAO DO PACIENTE            |  <- prefixado no servidor (omitido em RECIBO)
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
3. src/app/actions/ai.ts -- `generateEvolution` (merge + prompts documento/pagamento)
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
