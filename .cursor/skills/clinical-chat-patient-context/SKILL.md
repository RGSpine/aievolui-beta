---
name: clinical-chat-patient-context
description: >-
  Ester — agente clínica de pesquisa PRO por paciente: montagem de contexto interno (ficha, resumo,
  tópicos, métricas, pasta de exames, evoluções, histórico), agenda/financeiro
  sob demanda por termos explícitos do profissional, busca de evidência externa
  (PubMed/Perplexity híbrido), cota mensal e resposta Gemini Pro.
  Usar ao editar src/lib/clinical-chat/*, src/app/api/clinical-chat/route.ts,
  src/app/actions/clinical-chat.ts, UI em src/app/dashboard/clinical-chat/ ou
  limites em plan-limits.ts / evidence-quota.ts.
  Gatilhos: Ester, chat clínico, patient clinical chat, contexto do paciente no chat,
  agenda no chat, pagamento paciente chat, sessões pendentes, buildPatientContextForChat.
---

# Ester — agente clínica de pesquisa (contexto do paciente e evidência)

## Objetivo

Documentar o fluxo **pergunta do profissional → contexto interno + evidência externa opcional → resposta Gemini Pro**, para evitar regressões ao alterar prontuário, exames ou APIs de literatura.

## Pipeline completo

```
[UI] /dashboard/clinical-chat
  -> sidebar: listClinicalChatPatients (A–Z)
  -> thread: getClinicalChatSession
  -> ?patientId=<uuid> abre o chat do paciente (ex.: ficha /dashboard/patients/[id])
  -> POST /api/clinical-chat (texto ou áudio)
  -> GET /api/clinical-chat/recommendations (Indicações proativas — ver skill clinical-chat-recommendations)

[API] route.ts (cookie) e `/api/v1/clinical-chat` (Bearer)
  -> auth + rate limit de IA
  -> gating PRO: canUsePatientClinicalChat
  -> runClinicalChatRequest
  -> API v1 passa `activeIntraUser` resolvido do header; a web omite e usa o cookie

[Orquestração] run-clinical-chat.ts
  1. buildPatientContextForChat (contexto interno)
  2. transcribeAgentMedia se áudio (Gemini Flash multimodal)
  3. analyzeClinicalQuestion (Gemini Flash) → needsLiterature + queries anonimizadas
  4. searchClinicalEvidence se cota OK (PubMed + Perplexity em modo hybrid)
  5. buildClinicalChatUserPrompt + getGeminiModel (gemini-2.5-pro) → resposta
  6. persist PatientChatMessage (user + assistant)
  7. pruneClinicalChatMessages (retenção LGPD)
```

## Agenda e financeiro — só sob demanda (termos do profissional)

**Não** fazem parte do contexto interno padrão (`buildPatientContextForChat`). São injetados **apenas na mensagem atual** quando a pergunta contém termos explícitos detectados por [`agenda-finance-chat-triggers.ts`](../../../src/lib/clinical-chat/agenda-finance-chat-triggers.ts):

| Família | Exemplos de termos que disparam | Bloco injetado |
|---------|----------------------------------|----------------|
| **Agenda** | agenda, marcação, próxima consulta, compareceu, faltou, confirmar presença, frequência de consultas | Próximas marcações + recentes (status, confirmação, evolução vinculada) |
| **Financeiro** | pagamento, pacote, sessões pendentes, financeiro, PIX, valor combinado, caixa | Compras/pacotes + receitas recentes + total sessões pendentes |

Implementação: `detectAgendaFinanceChatTriggers` → `buildAgendaFinanceContextForChat` (Prisma read-only) → blocos no `buildClinicalChatUserPrompt`. Metadata da resposta: `agendaContextUsed`, `financeContextUsed`.

**Regra de produto:** perguntas só clínicas («resuma evoluções», «conduta atual») **nunca** carregam agenda/financeiro — evita vazamento administrativo e reduz tokens.

**Hub de integração:** [`patient-cross-feature-hub`](../patient-cross-feature-hub/SKILL.md)

## Persistência e retenção (LGPD)

| Regra | Constante | Valor | Onde |
|-------|-----------|-------|------|
| Memória da IA por pergunta | `CHAT_HISTORY_MESSAGES` | 12 | Só as últimas N mensagens vão ao Gemini |
| Teto de mensagens salvas | `CHAT_STORED_MESSAGES_MAX` | 100 | Por thread `userId + patientId` |
| Idade máxima | `CHAT_RETENTION_MONTHS` | 6 | Mensagens mais antigas são apagadas |

- Constantes centralizadas em [`constants.ts`](../../../src/lib/clinical-chat/constants.ts).
- Prune automático em [`retention.ts`](../../../src/lib/clinical-chat/retention.ts): após cada resposta (`run-clinical-chat.ts`) e ao abrir a thread (`getClinicalChatSession`).
- **Nova conversa:** `clearClinicalChatSession` apaga a sessão (cascade nas mensagens); botão na UI com confirmação.
- Aviso na UI (`PatientChatInput`): IA usa últimas 12 mensagens; histórico completo visível até os limites de retenção.

### Roadmap (fase 2 — não implementado)

Quando a thread ultrapassar `CHAT_HISTORY_MESSAGES`, gerar **resumo compacto** das mensagens antigas (Gemini Flash) e injetar no prompt como «Memória da conversa anterior», para contexto além das 12 turns sem aumentar tokens linearmente.

## Contexto interno (sempre enviado ao Gemini Pro)

Montado em [`build-patient-context.ts`](../../../src/lib/clinical-chat/build-patient-context.ts), com **orçamento único** `CHAT_TOTAL_BUDGET` (42 000 caracteres) partilhado entre blocos.

| Fonte Prisma | Campo / modelo | No prompt |
|--------------|----------------|-----------|
| Ficha | `Patient.name`, `age`, `diagnosis` | Cabeçalho da ficha |
| Resumo IA | `Patient.clinicalSummary` | Bloco «Resumo clínico» |
| Tópicos do caso | `Patient.clinicalCaseHighlights` | Bullets «Tópicos do caso» |
| Métricas | `PatientMetric` (24 mais recentes) | «Métricas clínicas (Evolução Visual)» |
| Exames anexados | `PatientExam` (12 mais recentes) | «Pasta Exames/Documentos» — usa `aiSummary` quando existir |
| Medicamentos/suplementos | `Evolution.medicationsAndSupplements` (15 evoluções recentes) | «Medicamentos e suplementos mencionados» — JSON estruturado extraído da evolução |
| Evoluções | `Evolution.content` (15 mais recentes) | «Evoluções recentes» — inclui texto de exames embutido em `saveEvolution` (`examsAnalysis`) |
| Conversa | `PatientChatMessage` (12 últimas) | «Histórico desta conversa» |

### Limites (alterar em conjunto prompt + skill)

Definidos em [`constants.ts`](../../../src/lib/clinical-chat/constants.ts):

| Constante | Valor | Notas |
|-----------|-------|-------|
| `CHAT_MAX_EVOLUTION_ROWS` | 15 | Ordem `date desc` |
| `CHAT_MAX_CHARS_PER_ROW` | 3000 | Por evolução |
| `CHAT_MAX_EXAM_ROWS` | 12 | `createdAt desc` |
| `CHAT_MAX_CHARS_PER_EXAM` | 2500 | Só `aiSummary` sanitizado |
| `CHAT_MAX_METRIC_ROWS` | 24 | `date desc` |
| `CHAT_TOTAL_BUDGET` | 42 000 | Evoluções → exames → métricas (ordem de consumo) |
| `CHAT_HISTORY_MESSAGES` | 12 | Histórico no prompt Gemini |
| `CHAT_STORED_MESSAGES_MAX` | 100 | Retenção por thread |
| `CHAT_RETENTION_MONTHS` | 6 | Retenção por idade |

### Exames sem `aiSummary`

Ficheiros só com upload manual aparecem com aviso na pasta de contexto. A IA **não** lê o PDF/imagem automaticamente.

**Análise sob demanda (chat):** quando o profissional pede **explicitamente** (ex.: «analise o hemograma anexado»), o fluxo em [`analyze-requested-exam.ts`](../../../src/lib/clinical-chat/analyze-requested-exam.ts):

1. `detectRequestedExamAnalysis` (Gemini Flash) — confirma pedido explícito + resolve `examId` no catálogo;
2. `runOnDemandExamAnalysis` — fetch do Storage + Gemini multimodal (PDF/imagem ≤ 8 MB);
3. Bloco `ANÁLISE SOB DEMANDA` só na mensagem atual; `aiSummary` atualizado no `PatientExam` (cache);
4. Não dispara em perguntas gerais sobre valores já no prontuário.

Requer `canAnalyzeImages` (PRO). Não conta na cota Perplexity.

## Evidência externa (opcional)

| Etapa | Modelo / API | Quando |
|-------|--------------|--------|
| Classificar pergunta | Gemini Flash | Sempre que provedor configurado |
| PubMed | NCBI E-utilities | Modo `hybrid` / `pubmed` |
| Perplexity Sonar | `PERPLEXITY_SONAR_MODEL` (padrão `sonar`) | Modo `hybrid` / `perplexity` / fallback `both` |

- Até **2 queries** por mensagem (`MAX_QUERIES_PER_MESSAGE`).
- **Não** chamar literatura para perguntas só de prontuário (valores de exame já no contexto, resumo de evoluções, etc.) — ver `analyze-question.ts`.

## Cota mensal (custo Perplexity)

- **40 buscas de evidência/mês/PRO** (`PRO_CLINICAL_CHAT_EVIDENCE_SEARCHES_PER_MONTH`).
- Conta `metadata.evidenceSearchAttempted` na mensagem do assistente (mês UTC).
- Env: `CLINICAL_CHAT_EVIDENCE_MONTHLY_LIMIT`.
- Ao esgotar: resposta só com contexto interno + aviso no prompt (`evidenceQuotaExceeded`).

## Resposta final

- **LLM:** `getGeminiModel()` → `GEMINI_MODEL` (padrão `gemini-2.5-pro`).
- Markdown leve na UI: `ChatAssistantMarkdown.tsx`.
- Citações externas: `ChatCitationsList.tsx` (PubMed / Perplexity / Consensus).

## Checklist ao alterar

1. Novas fontes de contexto **clínico** → `buildPatientContextForChat` + `buildClinicalChatUserPrompt` + regra 1 do system instruction.
2. Novos termos de agenda/financeiro no chat → `agenda-finance-chat-triggers.ts` + testes; dados → `build-agenda-finance-context-for-chat.ts`.
3. Novos limites → `constants.ts` e tabela nesta skill.
4. Retenção / nova conversa → `retention.ts`, `clearClinicalChatSession`, UI thread + input.
5. Perguntas que não devem gastar Perplexity → `analyze-question.ts` regra 2.
6. Cota → `evidence-quota.ts` + `plan-limits.ts` + UI `PatientChatInput` (contador).
7. Segurança: queries de literatura **sem PII**; dados clínicos só via Prisma autenticado (nunca Supabase REST no cliente).

## Skills relacionadas

- Hub agenda + financeiro + evolução + chat: [`patient-cross-feature-hub`](../patient-cross-feature-hub/SKILL.md)

## Ficheiros principais

```
src/lib/clinical-chat/
  constants.ts               # limites contexto + retenção
  build-patient-context.ts   # contexto interno clínico
  agenda-finance-chat-triggers.ts      # termos que disparam agenda/financeiro
  build-agenda-finance-context-for-chat.ts  # blocos sob demanda
  retention.ts               # prune LGPD
  run-clinical-chat.ts       # orquestração
  analyze-question.ts        # classificação literatura
  analyze-requested-exam.ts  # análise sob demanda de exame anexado
  exam-catalog.ts            # catálogo para resolver exame
  evidence-providers.ts      # hybrid PubMed + Perplexity
  evidence-quota.ts          # cota mensal
  citations.ts

src/app/api/clinical-chat/route.ts
src/app/actions/clinical-chat.ts
src/app/dashboard/clinical-chat/page.tsx
src/components/dashboard/clinical-chat/*
```
