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

Permitir que o profissional de saude gere documentos clinicos formatados (PDF) a partir de rascunho textual, audio e/ou anexos, usando IA generativa para estruturar o conteudo.

## Pipeline completo

```
UI (page.tsx) -> Server Action (generateClinicalDocument)
  -> monta prompt (clinical-document-types.ts + userPrompt)
  -> Gemini 3.1-pro (generateContentSafe c/ timeout + retry)
  -> sanitizeText (DOMPurify)
  -> buildClinicalDocumentPdf (jsPDF)
  -> upload Supabase Storage
  -> createAiGeneratedPatientExam (Prisma)
  -> sendGeneratedDocumentEmail (fire-and-forget)
  -> retorno ao cliente (download + botoes)
```

## Modelo LLM

Definicoes centralizadas em `src/lib/gemini.ts` (`GEMINI_MODEL`, `GEMINI_FAST_MODEL`, env opcionais).

**Politica (2 Flash + 3 Pro):** duas frentes **Flash** (`gemini-2.5-flash`, `getGeminiFastModel`) e tres **Pro** (`gemini-3.1-pro-preview`, `getGeminiModel`). No codigo actual, **uma** chamada usa explicitamente `getGeminiFastModel` (revisao do rascunho); a segunda frente Flash e o **mesmo** stack (`GEMINI_FAST_MODEL` / `getGeminiFastModel`) para qualquer nova tarefa leve que venha a integrar o fluxo. **Nunca** usar `gemini-2.0-flash` como default — deixou de estar disponivel para contas novas na API.

Cinco capacidades no fluxo do utilizador (produto); **quatro** correspondem a chamadas `generateContent` (1 Flash + 3 Pro); os **modelos de referencia** entram no mesmo pedido Pro que a geracao do PDF:

| # | Capacidade (UI) | Modelo | Onde |
|---|---|---|---|
| 1 | Revisar com IA | **gemini-2.5-flash** | `reviseClinicalDocumentText` (ai.ts) |
| 2 | Segunda frente Flash (arquitectura) | **gemini-2.5-flash** | `GEMINI_FAST_MODEL` + `getGeminiFastModel` — hoje so a linha 1 usa este getter no repo |
| 3 | Acrescentar com **audio** (merge) | **gemini-3.1-pro-preview** | POST `/api/evolution` → `generateEvolution` (ai.ts) |
| 4 | **Anexar exames** (merge) | **gemini-3.1-pro-preview** | Mesmo handler; multimodal + JSON |
| 5 | **Gerar documento** (corpo + ate 2 templates em linha) | **gemini-3.1-pro-preview** | `generateClinicalDocument` (generated-documents.ts) |

## Regras de formato do conteudo gerado

A IA recebe estas regras nos prompts (common em clinical-document-types.ts + userPrompt em generated-documents.ts):

1. **Sem markdown** -- proibido asteriscos, cerquilhas, hifens como bullet, crases triplas.
2. **Sem data no corpo** -- a data e inserida automaticamente no rodape do PDF pelo sistema.
3. **Sem bloco de assinatura** -- nome, conselho e numero do profissional ja constam no rodape do PDF.
4. **Sem saudacoes de encerramento** -- proibido "Atenciosamente", "Cordialmente", etc.
5. **Sem dados inventados** -- a IA nao deve criar informacoes clinicas que nao estejam no material fornecido.
6. **Diagnostico condicional** -- o diagnostico da ficha do paciente so e mencionado se for clinicamente relevante ao conteudo do documento. Se irrelevante, omite-se.
7. **Titulo do PDF alinhado ao dropdown** -- `pdfTitleForDocumentType` deve refletir o mesmo nome do tipo no menu (ex.: Pedido de Exame -> `PEDIDO DE EXAME`).
8. **Identificacao no corpo (IA), exceto Recibo** -- `buildClinicalDocumentPdf` nao adiciona blocos fixos PACIENTE, IDADE nem "CONTEUDO DO DOCUMENTO". A IA inicia com **IDENTIFICACAO DO PACIENTE** (Nome / Idade) em todos os tipos **exceto RECIBO**; em RECIBO nao ha nome/idade do utente e o prompt nao inclui contexto de paciente.
9. **Corpo apos o titulo** -- apenas o texto gerado pela IA, sem cabecalhos extras do sistema.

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
2. src/app/actions/generated-documents.ts -- pipeline de geracao + PDF + userPrompt
3. src/app/actions/ai.ts -- reviseClinicalDocumentText (revisao com flash)
4. src/app/dashboard/generate-document/page.tsx -- UI do formulario e pos-geracao
5. src/lib/plan-limits.ts -- quotas e permissoes por plano
6. src/app/actions/patient-exams.ts -- createAiGeneratedPatientExam + listagem
7. src/lib/gemini.ts -- configuracao dos modelos e generateContentSafe

## Seguranca

- Inputs validados com Zod antes de qualquer logica
- Textos sanitizados com sanitizeText (DOMPurify) antes de gravar/inserir no PDF
- Rate limiting via checkRateLimit + DOCUMENT_GENERATION_RATE_LIMIT
- Upload de templates valida MIME type e tamanho maximo
- Filenames sanitizados para Supabase Storage (sem espacos, sem acentos)
