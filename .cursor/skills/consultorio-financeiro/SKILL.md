---
name: consultorio-financeiro
description: >-
  Agente Financeiro do Consultório: registro de entradas/despesas por texto, áudio
  ou foto (DeepSeek-v4-flash raciocina; Gemini Flash só transcreve/OCR), vínculo a
  pacientes novos/existentes, gastos fixos recorrentes materializados e relatórios
  bruto/líquido por dia/semana/mês/trimestre/semestre/ano. Usar ao editar
  src/lib/finance/* , src/app/actions/clinic-finances.ts, src/app/api/finance-agent,
  ou a UI em src/app/dashboard/finances + src/components/dashboard/finances/*.
  Gatilhos: agente financeiro, entrada bruta, total líquido, gasto fixo, despesa
  flutuante, RecurringExpense, getFinancePeriodReport, deepseek-v4-flash, materializar
  despesa, período financeiro, relatório por período.
---

# Consultório Financeiro — Agente + relatórios por período

## Objetivo

Documentar a feature **Consultório Financeiro** com o **Agente Financeiro**: como uma fala/texto/foto vira um lançamento confirmado, como gastos fixos viram lançamentos reais por período e como o relatório calcula **bruto → despesas (fixas + variáveis) → líquido** em dia/semana/mês/trimestre/semestre/ano. Acessível em `/dashboard/finances` — **apenas plano Premium, Consultório ou Clínica** (`canUseOfficeFinance`).

## Princípio inegociável

**A IA nunca faz aritmética de dinheiro.** O DeepSeek só interpreta intenção e extrai campos; **todo cálculo de centavos e datas vive em código** (`src/lib/finance/period.ts`, `recurring-expense.ts`, agregações em `clinic-finances.ts`). Nada é persistido sem confirmação humana na UI.

## Divisão de modelos (DeepSeek é texto puro)

`deepseek-v4-flash` (env `DEEPSEEK_MODEL`) **não tem visão nem áudio**. Por isso:

```
Áudio ─┐
Foto  ─┼─► Gemini Flash (transcrição/OCR → texto cru)  ─┐
Texto ─┘                                                 ├─► DeepSeek-v4-flash (JSON mode):
Texto manual ────────────────────────────────────────────┘    intenção + extração de campos
                                                               │
                                                               ▼
                                                   Zod valida → UI confirma → Server Action grava
```

- `src/lib/finance/agent-transcribe.ts` → **só** transcreve/OCR (Gemini Flash, `getAudioMultimodalModelIds`).
- `src/lib/finance/agent.ts` → **só** raciocina (DeepSeek via `generateTextWithDeepSeek({ jsonMode: true })`).

## Pipeline do agente

```
[UI] FinanceAgentBox.tsx (texto + MediaRecorder + upload)
  -> fetch POST /api/finance-agent (FormData: text, audio, imageFiles, audioDurationSec)

[API] src/app/api/finance-agent/route.ts
  -> auth + rate limit + gating de anexos por plano
  -> áudio longo (≥180s ou ~6 MB, `shouldUseAsyncAudioMode`): 202 + FinanceAgentJob
  -> síncrono: runFinanceAgentRequest (Gemini transcreve → DeepSeek raciocina) → proposal (+ report)

[Worker] src/lib/finance-agent-job-worker.ts
  -> cron `/api/cron/evolution-jobs` (após evolução e extração financeira)
  -> GET /api/finance-agent/jobs/[jobId] + pollFinanceAgentUntilDone no browser

[UI] mostra cartão de confirmação editável → Confirmar:
  - income/expense → createFinancialTransaction (source=AGENT)
  - patient_sale → createPatientPurchase (+ receita no caixa se registerPayment)
  - paciente novo → createPatient → vincula
  - fixed → upsertRecurringExpense
```

## Preenchimento por formulário (áudio / PDF / foto)

Além do **Agente Financeiro** (caixa única), cada secção de `/dashboard/finances` tem barra própria de intake:

```
[UI] FinanceFormIntakeToolbar.tsx (por secção + card global target=auto)
  -> POST /api/office-finance/extract (FormData: audio, imageFiles, extractTarget)

[API] src/app/api/office-finance/extract/route.ts
  -> auth + rate limit + gating anexos (STARTER+)
  -> áudio longo: 202 + OfficeFinanceExtractionJob (worker em office-finance-job-worker.ts)

[IA] src/lib/office-finance-ai-extract.ts
  -> Gemini Flash (multimodal): OCR de PDF/imagem + áudio → JSON estruturado (`responseMimeType: application/json`)
  -> normalizeOfficeFinanceModelJson (coerção pt-BR, arrays de catálogo, aliases de recordType) → Zod
  -> envelopeFromModelOutput → suggestedCatalog | suggestedRecurring | patient_sale | standalone

  Nota: este fluxo NÃO usa DeepSeek — só o Agente Financeiro (`/api/finance-agent`) usa DeepSeek após transcrição Gemini.

[Targets] src/lib/office-finance-extract-target.ts
  auto | catalog | purchase | standalone | recurring
  (prompt reforça OCR de tabelas PDF no target catalog: array `services`, valor à vista em `price`, crédito/parcelas na `description`)
```

| Secção UI | `extractTarget` | Campos preenchidos |
|-----------|-----------------|-------------------|
| Card global | `auto` | roteia pelo `recordType` detectado |
| Serviços e preços | `catalog` | nome, descrição, valor padrão (`suggestedCatalog`) |
| Gastos fixos | `recurring` | nome, valor, categoria, frequência, dia, forma (`suggestedRecurring`) |
| Venda ao paciente | `purchase` | paciente, serviço, valor, pagamento |
| Lançamento avulso | `standalone` | tipo, valor, data, forma, descrição |

**Catálogo + PDF:** envie PDF de tabela de preços no target `catalog`. O prompt pede array `services` com **todos** os planos/serviços visíveis. Regras de separação:

| Campo | Conteúdo |
|-------|----------|
| **name** | Título curto, sem R$ (ex.: `Plano de 12 Atendimentos`) |
| **price / agreedAmountReais** | Total **à vista** em número (ex.: `1440` para R$ 1.440,00) |
| **description** | Preço por sessão + linha de **Crédito** (parcelas com juros); planos mensais aqui |
| **packageSessionsGuess** | Nº de sessões quando for pacote (4, 8, 12…) |

❌ Errado: nome `"Plano de 12 Atendimentos (R$ 1.440,00 à vista)"` com price `0`.  
✅ Certo: nome `"Plano de 12 Atendimentos"`, price `1440`, description `"R$ 120,00 por sessão. Crédito: até 3x de R$ 552,00."`

Revise sempre antes de «Adicionar ao catálogo».

`intent` ∈ `register_income | register_patient_sale | register_expense | define_fixed_expense | report | unclear`.

- **`register_income`**: entrada avulsa no caixa (sem pacote de sessões).
- **`register_patient_sale`**: venda de serviço do catálogo (SINGLE ou PACKAGE) → `createPatientPurchase`; UI precisa de `services` ativos em `FinanceAgentBox`.

## Despesas fixas (materialização)

- Template em **`RecurringExpense`** (`frequency` WEEKLY/MONTHLY/YEARLY, `anchorDay`, `active`, vigência).
- `materializeRecurringExpensesForRange` gera **uma `FinancialTransaction` por ocorrência** dentro do período (e do período anterior, para o delta), `source=RECURRING`, `expenseNature=FIXED`.
- **Idempotência**: índice único `(recurringExpenseId, periodKey)` + `createMany({ skipDuplicates: true })`. Não duplica e **não sobrescreve** linhas existentes/editadas. Por isso o **líquido bate com a lista de lançamentos**.
- `periodKey` por ocorrência: `rec-M:yyyy-LL` (mensal), `rec-W:weekYear-Www` (semanal), `rec-Y:yyyy` (anual).

## Períodos (`src/lib/finance/period.ts`)

- Presets `DAY/WEEK/MONTH/QUARTER/SEMESTER/YEAR`, fuso `America/Sao_Paulo` (Luxon), via `resolveFinancePeriod({ preset, anchorIso?, offset })`.
- `startUtc` inclusivo, **`endUtc` exclusivo** — consultar com `occurredAt >= start && occurredAt < end`.
- `previousFinancePeriod` para o comparativo (delta %).

## Ficheiros-chave

| Área | Caminho |
|------|---------|
| Caixa única do agente (UI) | `src/components/dashboard/finances/FinanceAgentBox.tsx` |
| Barra áudio/PDF por formulário | `src/components/dashboard/finances/FinanceFormIntakeToolbar.tsx` |
| Targets de extração | `src/lib/office-finance-extract-target.ts` |
| Extração IA (envelope) | `src/lib/office-finance-ai-extract.ts` |
| Rota extract | `src/app/api/office-finance/extract/route.ts` |
| Worker extract assíncrono | `src/lib/office-finance-job-worker.ts` |
| Relatório por período (UI) | `src/components/dashboard/finances/FinancePeriodReport.tsx` |
| Gastos fixos CRUD (UI) | `src/components/dashboard/finances/RecurringExpensesPanel.tsx` |
| Helpers de formato/centavos (UI) | `src/components/dashboard/finances/finance-format.ts` |
| Página | `src/app/dashboard/finances/page.tsx` |
| Rota do agente | `src/app/api/finance-agent/route.ts` |
| Polling job assíncrono | `src/lib/finance-agent-async-client.ts` |
| Worker + fila | `src/lib/finance-agent-job-worker.ts` |
| Pipeline compartilhado sínc/async | `src/lib/finance/run-finance-agent-request.ts` |
| GET job status | `src/app/api/finance-agent/jobs/[jobId]/route.ts` |
| Raciocínio DeepSeek | `src/lib/finance/agent.ts` |
| Transcrição/OCR (Gemini) | `src/lib/finance/agent-transcribe.ts` |
| Cliente DeepSeek (jsonMode/reasoningEffort) | `src/lib/deepseek.ts` |
| Períodos (Luxon) | `src/lib/finance/period.ts` |
| Materialização de fixos | `src/lib/finance/recurring-expense.ts` |
| Server actions (relatório, fixos, tx) | `src/app/actions/clinic-finances.ts` |
| Schema/migration | `prisma/schema.prisma`, migrations `20260607210000_*` e `20260608120000_finance_agent_async_job/` |

## Modelo de dados (novidades)

- **`RecurringExpense`** — gasto fixo salvo.
- **`FinancialTransaction`** ganhou `expenseNature` (FIXED/VARIABLE), `category`, `source` (MANUAL/AUDIO/PHOTO/AGENT/RECURRING), `recurringExpenseId`, `periodKey` + único `(recurringExpenseId, periodKey)`.
- Enums: `ExpenseNature`, `FinancialEntrySource`, `RecurringExpenseFrequency`.
- **`FinanceAgentJob`** — fila assíncrona do agente (áudio longo; mesmo enum `EvolutionProcessingJobStatus`).

## Vínculo unificado paciente ↔ agenda ↔ evolução

- A ficha do paciente usa `PatientServicesPanel`: texto/áudio/foto apenas
  preenchem um rascunho de venda; a confirmação chama `createPatientPurchase`.
- `PatientServicePurchase` é o contrato comercial; `FinancialTransaction` é o
  caixa; `PatientServiceSession` + `SessionConsumptionEvent` controlam realização.
- Vendas manuais usam `idempotencyKey`; vendas da Agenda usam também
  `originAppointmentId`, impedindo uma segunda venda/receita para o mesmo slot.
- Ao concluir a Agenda, o reconciliador prioriza `patientServiceSessionId` do
  slot e serializa Agenda/Evolução por paciente/dia.
- Uma sessão só pode ter um `SessionConsumptionEvent` (restrição única no banco).
- Evolução fora da Agenda pode sugerir serviço do catálogo, mas exige confirmação
  e nunca presume pagamento.

## Server actions (contrato a não quebrar)

- `getFinancePeriodReport({ preset, anchorIso?, offset? })` → `{ totals(grossIncome/fixedExpense/variableExpense/totalExpense/net), previous(delta%), byCategory, byMethod, topPatients, timeseries }`. Materializa fixos **antes** de somar.
- `upsertRecurringExpense | listRecurringExpenses | setRecurringExpenseActive`.
- `createFinancialTransaction` aceita `expenseNature/category/source` (despesa default = VARIABLE; receita ignora natureza).

## Segurança (alinhado a `security-gold-standard`)

- Tudo via Server Actions/route autenticadas + **Zod** + `sanitizeText`; nunca Supabase REST no cliente.
- **Plano:** `canUseOfficeFinance` (Premium+) em `getFinanceAccess`, `clinic-finances.ts`, fiscal-* e rotas `/api/finance-agent` + `/api/office-finance/*` — ver skill [`plan-access-gates`](../plan-access-gates/SKILL.md).
- UI: `PremiumFeatureUpsellScreen` na página; menu ☰ oculta `/dashboard/finances` quando bloqueado.
- `RecurringExpense` tem **RLS deny-by-default** (migration), como as demais tabelas financeiras.
- `/api/finance-agent` está em `SENSITIVE_API_PREFIXES` (`proxy.ts`) e usa `AI_GENERATION_RATE_LIMIT`.
- Anexos (foto/PDF) no extrator: Profissional+ **quando** o usuário já tem Premium+ (módulo liberado).

## Checklist ao alterar esta feature

1. Mudou enums/campos financeiros → editar `schema.prisma` **e** criar migration + `npx prisma generate` (aplicar com `prisma migrate deploy`).
2. Mudou cálculo de período → só em `period.ts` (nunca no prompt).
3. Mudou intenções/campos do agente → `financeAgentOutputSchema` + prompt em `agent.ts` + draft/confirm em `FinanceAgentBox.tsx`.
4. Mudou extração por formulário → `office-finance-ai-extract.ts` + `extractTarget` + `applyFinanceExtractionEnvelope` em `page.tsx` / `RecurringExpensesPanel.tsx`.
5. Mudou modelo DeepSeek → `DEEPSEEK_MODEL` no `.env` (não hard-code); transcrição multimodal continua no Gemini.
6. Atualizar **esta skill** se o diagrama/ficheiros mudarem.

## Skills relacionadas

- Matriz de planos e bloqueios: [`plan-access-gates`](../plan-access-gates/SKILL.md)
- Áudio assíncrono e MediaRecorder: [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md)
- Hub paciente (agenda ↔ evolução ↔ chat): [`patient-cross-feature-hub`](../patient-cross-feature-hub/SKILL.md)
- Consumo de sessões de pacote (agenda/evolução): mesma página, ver `src/lib/finance/reconcile-session.ts`.
