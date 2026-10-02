---
name: consultorio-financeiro
description: >-
  Agente Financeiro do Consultório: registro de entradas/despesas por texto, áudio
  ou foto (DeepSeek-v4-flash raciocina; Gemini Flash só transcreve/OCR), vínculo a
  pacientes novos/existentes, gastos fixos recorrentes materializados e relatórios
  bruto/líquido por dia/semana/mês/trimestre/semestre/ano. Usar ao editar
  src/lib/finance/* , src/app/actions/clinic-finances.ts, fiscal-*, src/app/api/finance-agent,
  ou a UI em src/app/dashboard/finances + src/components/dashboard/finances/*.
  Gatilhos: agente financeiro, entrada bruta, total líquido, gasto fixo, despesa
  flutuante, RecurringExpense, getFinancePeriodReport, finance-rbac, period-report,
  createPatientPurchase, deepseek-v4-flash, materializar despesa, período financeiro,
  relatório por período, RBAC MEMBER ADMIN fiscal.
---

# Consultório Financeiro — Agente + relatórios por período

## Objetivo

Documentar a feature **Consultório Financeiro** com o **Agente Financeiro**: como uma fala/texto/foto vira um lançamento confirmado, como gastos fixos viram lançamentos reais por período e como o relatório calcula **bruto → despesas (fixas + variáveis) → líquido** em dia/semana/mês/trimestre/semestre/ano. Acessível em `/dashboard/finances` — **apenas plano Premium, Consultório ou Clínica** (`canUseOfficeFinance`).

## Princípio inegociável

**A IA nunca faz aritmética de dinheiro.** O DeepSeek só interpreta intenção e extrai campos; **todo cálculo de centavos e datas vive em código** (`src/lib/finance/period.ts`, `recurring-expense.ts`, `period-report.ts`). Nada é persistido sem confirmação humana na UI.

## RBAC (Intra User — Clínica)

Fonte: `src/lib/finance/finance-rbac.ts` (`getFinanceAccessRole`, `requireFinanceAdmin`, `requirePatientServicesManage`, `canAccessFinanceAdminAreas`).

| Papel | Pode |
|-------|------|
| **ADMIN** (plano individual, dono, ou perfil ADMIN) | Catálogo CRUD, vendas/pacotes, despesas, fixos, relatório, fiscal, agente com report |
| **MEMBER** | Catálogo **só leitura** + **entradas** avulsas (`createFinancialTransaction` INCOME de paciente no escopo) |
| **MEMBER** + `canManagePatientServices` | Também vende/baixa sessões na ficha do paciente (`createPatientPurchase`, consumo, recebimento vinculado à compra) |
| **DENIED** | Sem perfil ativo em plano de equipe — fail-closed |

O ADMIN liga/desliga `canManagePatientServices` por Intra User em **Meu Perfil → Equipe** (`IntraUser.canManagePatientServices`, default `true`).

Regras server-side (não confiar só na UI):

- Evolução em paciente com plano ativo baixa a próxima sessão na data do atendimento (`onEvolutionRecorded` / `evolution-session-consumption.ts`) — não cria INCOME sozinha. Duas evoluções no mesmo dia baixam duas sessões; Agenda+Evolução da mesma visita continua 1 baixa. Data da evolução usa meio-dia SP (`attendanceDateToSaoPauloNoon`) para o dia civil em Serviços/Fiscal. Se o paciente já tem sessões PENDING, a Nova Evolução **não** cria compra nova (só se o áudio indicar contratação). Gate: Premium / Consultório / Clínica (`canUseOfficeFinance`).
- **Fim de plano (2 ou 1 sessão restante):** toast + banner em Serviços/Fiscal + item no sino do dashboard (`package_ending`) + push dedupe `package-ending:{purchaseId}:{remaining}` (`notifyPackageNearEnd`). Recomputado de PENDING; Intra Users veem via conta do tenant.
- **Mensalidade (`ServiceBillingMode.MONTHLY`):** catálogo e venda guardam `billingMode` + `periodStart`/`periodEnd` (mês civil SP). Keywords (mensalidade, mensal, por mês…) em nome/descrição/áudio/PDF → `detectServiceBillingModeFromText`. Aviso no **meio da mensalidade** (2ª metade do período) em Serviços/Fiscal + sino `monthly_mid_period` — não usa near-end de sessões.
- Consultório/Clínica: ADMIN vê em Analisar o painel «Atendimentos da equipe» (`listTeamEvolutionAttendances`) — data, Intra User, baixa de sessão, serviço/plano fechado. MEMBER não vê.
- **Balanço dos colaboradores** (ADMIN · Consultório/Clínica): aba em Analisar — comissão % por Intra User (`commissionRateBps`), base = `allocatedPriceCents` das sessões atendidas no período (semana/quinzena/mês), devido/pago/saldo, e `recordCollaboratorPayout` cria despesa `source=COLLABORATOR_PAYOUT` + `CollaboratorPayout`. Isolado por tenant. MEMBER não vê.
- `createPatientPurchase` / `consumeServiceSessionManual` / `consumePatientPurchaseSessionsByDates` → `requirePatientServicesManage()`
- Recebimento de compra (`createFinancialTransaction` com `purchaseId` **ou** auto-vínculo por valor/paciente) → MEMBER precisa da mesma permissão (`requirePatientServicesManage` após resolver a compra)
- Relatório `getFinancePeriodReport` → `requireFinanceAdmin()`
- Fiscal (`fiscal-export`, `fiscal-nfse`, `fiscal-issuer`, `fiscal-profile`) → `requireFinanceAdmin()`
- NFS-e: emissão + **cancelamento** (`cancelNfseForTransaction`, Fase 1.2) + BYOK (`saveMyNotaasByokApiKey`)
- Docs fiscais: `docs/FISCAL-EMISSAO-FASE-1.md` … `FASE-1.2.md`
- Testes RBAC/P2: `npm run test:finance-rbac` (`finance-rbac-p2.test.ts`)
- Estorno: `voidFinancialTransaction` (ADMIN; bloqueia se NFS-e ISSUED/fila); edição meta: `updateFinancialTransactionMeta`
- Pendências: `listPendingPaymentPurchases` + deep-link `?action=pending|collect`
- Agenda → financeiro: `buildAgendaWeekFinanceLink(weekStartIso)`
- Agente: `allowPeriodReport` só se `canAccessFinanceAdminAreas()` (fail-closed no job se omitido)
- Agenda `register_income` → `assertPatientAccessible` no paciente da marcação
- `registerAppointmentCashIncome` → exige `canUseOfficeFinance` no tenant

## Relatório de período (não é Server Action pública)

- **Lógica:** `src/lib/finance/period-report.ts` (`import "server-only"`) → `getFinancePeriodReportForUser(professionalUserId, input)`
- **Action autenticada:** `getFinancePeriodReport` em `clinic-finances.ts` (auth + ADMIN + chama o módulo)
- **Nunca** reexportar `getFinancePeriodReportForUser` como `"use server"` — era IDOR cross-tenant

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
  -> allowPeriodReport = canAccessFinanceAdminAreas()
  -> áudio longo (≥180s ou ~6 MB, `shouldUseAsyncAudioMode`): 202 + FinanceAgentJob (+ allowPeriodReport no payload)
  -> síncrono: runFinanceAgentRequest (Gemini → DeepSeek) → proposal (+ report se ADMIN)

[Worker] src/lib/finance-agent-job-worker.ts
  -> cron `/api/cron/evolution-jobs` (após evolução e extração financeira)
  -> GET /api/finance-agent/jobs/[jobId] + pollFinanceAgentUntilDone no browser

[UI] mostra cartão de confirmação editável → Confirmar:
  - income/expense → createFinancialTransaction (source=AGENT)
  - patient_sale → createPatientPurchase (+ receita no caixa se registerPayment) [ADMIN]
  - paciente novo → createPatient → vincula
  - fixed → upsertRecurringExpense [ADMIN]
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
| Venda ao paciente | `purchase` | paciente, serviço, valor, pagamento, **sessões já realizadas** (`performedSessionDatesGuess` → `suggestedPerformedSessionYyyyMmDd`) |
| Lançamento avulso | `standalone` | tipo, valor, data, forma, descrição |

**Catálogo + PDF:** envie PDF de tabela de preços no target `catalog`. O prompt pede array `services` com **todos** os planos/serviços visíveis. Regras de separação:

| Campo | Conteúdo |
|-------|----------|
| **name** | Título curto, sem R$ (ex.: `Plano de 12 Atendimentos`) |
| **price / agreedAmountReais** | Total **à vista** em número (ex.: `1440` para R$ 1.440,00) |
| **description** | Preço por sessão + linha de **Crédito** (parcelas com juros); planos mensais aqui |
| **packageSessionsGuess** | Nº de sessões quando for pacote (4, 8, 12…) |
| **billingModeGuess** | `MONTHLY` se mensalidade; senão `SESSION` (detectado também por keywords) |

❌ Errado: nome `"Plano de 12 Atendimentos (R$ 1.440,00 à vista)"` com price `0`.  
✅ Certo: nome `"Plano de 12 Atendimentos"`, price `1440`, description `"R$ 120,00 por sessão. Crédito: até 3x de R$ 552,00."`

Revise sempre antes de «Adicionar ao catálogo».

### Forma de pagamento e parcelas (áudio)

Parser determinístico: `src/lib/finance/portuguese-payment.ts` (`inferPortuguesePayment`, `extractInstallmentCount`).

| Campo | Origem |
|-------|--------|
| `paymentMethodGuess` / `method` | PIX, dinheiro, crédito/débito/cartão→CARD, TED… |
| `installmentCountGuess` / `installmentCount` | "em 5x", "parcelado em oito vezes", "3 parcelas" |
| `cardKindGuess` / `cardKind` | CREDIT vs DEBIT |
| `suggestedPaymentNote` | Ex.: "Cartão de crédito em 5x" → notas/descrição |

Fluxos: extract (`office-finance-ai-extract`) **e** agente DeepSeek (`agent.ts` — pré-processa aliases pt antes do Zod, senão `"crédito"` quebrava a validação).

UI: ficha do paciente + Agente mostram parcelas quando method=CARD; datas de sessão usam meio-dia `America/Sao_Paulo` (`yyyyMmDdToSaoPauloNoon`). Crédito/Nx vêm **pré-preenchidos** no rascunho — o profissional só edita se quiser corrigir.

### Ponte paciente ↔ caixa (duas pontas)

| Direção | Comportamento |
|---------|----------------|
| Ficha → Caixa | Compra com pagamento / «Registrar pagamento» cria `FinancialTransaction` INCOME com `purchaseId` → aparece em Registrar/Analisar |
| Caixa → Ficha | Entrada com `patientId`: se existir **exatamente 1** compra pendente do mesmo valor, auto-vincula `purchaseId` («Pago no caixa»). Sempre lista em «Entradas no Consultório Financeiro» via `listPatientCashEntries` |

### Pacote com sessões já realizadas (áudio na ficha do paciente)

Quando o profissional diz que o paciente **já fez** N sessões em datas concretas:

1. A extração preenche `performedSessionDatesGuess` (sinónimos: “já realizou”, “foram feitas”, “sessões realizadas”…).
2. O envelope devolve `suggestedPerformedSessionYyyyMmDd` (yyyy-mm-dd; `dd/mm` sem ano → ano atual ou anterior se a data cair no futuro).
3. `PatientServicesPanel` mostra as datas no rascunho e, ao confirmar, envia `preConsumedSessions` a `createPatientPurchase`.
4. As primeiras N sessões nascem `CONSUMED` nas datas informadas; o resto fica `PENDING`.

`occurredDateGuess` = data da **contratação/pagamento**, não das sessões.

### Atualizar sessões de plano já existente (áudio)

Além de **criar** planos com sessões pré-consumidas, o áudio pode só **atualizar** sessões PENDING:

1. Extração preenche `saleActionGuess: "mark_sessions_done"` + `performedSessionDatesGuess`.
2. Parser PT (`src/lib/finance/portuguese-session-dates.ts`) reconhece formas como:
   - "marcar como realizadas 08 de julho, 16 de julho"
   - "realizou as sessões do plano nos dias 07, 09, 14, 16, 21, 23, 28 e 30 de julho"
   - "21/07, 08/08" / dias nus + mês na narrativa
3. Envelope: `suggestedSaleAction === "mark_sessions_done"` + `suggestedPerformedSessionYyyyMmDd`.
4. `PatientServicesPanel` mostra rascunho editável (plano + datas) e, ao confirmar, chama `consumePatientPurchaseSessionsByDates`.
5. Aba **Registrar** (`page.tsx` / `FinanceRegisterPanel`): aplica `suggestedPerformedSessionYyyyMmDd` e `mark_sessions_done` (baixa automática com confirmação via toast); pacote novo guarda `preConsumedSessions`.
6. Agente Financeiro (`agent.ts` / `FinanceAgentBox`): `performedSessionDates` → `suggestedPerformedSessionYyyyMmDd` → `preConsumedSessions` na confirmação.

Heurística: sem valor/pacote novo + datas de realização → `mark_sessions_done`; com pacote/valor/contratação → `new_sale` (pode ainda usar `preConsumedSessions`).


`intent` ∈ `register_income | register_patient_sale | register_expense | define_fixed_expense | report | unclear`.

- **`register_income`**: entrada avulsa no caixa (sem pacote de sessões).
- **`register_patient_sale`**: venda de serviço do catálogo (SINGLE ou PACKAGE) → `createPatientPurchase`; UI precisa de `services` ativos em `FinanceAgentBox`.

## Despesas fixas (materialização)

- Template em **`RecurringExpense`** (`frequency` WEEKLY/MONTHLY/YEARLY, `anchorDay`, `active`, vigência).
- `materializeRecurringExpensesForRange` gera **uma `FinancialTransaction` por ocorrência** dentro do período (e do período anterior, para o delta), `source=RECURRING`, `expenseNature=FIXED`.
- **Idempotência**: índice único `(recurringExpenseId, periodKey)` + `createMany({ skipDuplicates: true })`. Não duplica e **não sobrescreve** linhas existentes/editadas. Por isso o **líquido bate com a lista de lançamentos**.
- `periodKey` por ocorrência: `rec-M:yyyy-LL` (mensal), `rec-W:weekYear-Www` (semanal), `rec-Y:yyyy` (anual).
- **Desativar** (`setRecurringExpenseActive(false)`): estorna lançamentos `RECURRING` do período corrente em diante (`voidReason=recurring:deactivated`). Reativar reabre esses estornos e rematerializa.
- **Excluir** (`deleteRecurringExpense`): estorna todos os lançamentos automáticos (`recurring:deleted`) e apaga o cadastro. Bloqueia se houver NFS-e emitida/em fila.
- Relatório chama `voidInactiveRecurringFromCurrentPeriod({ fromUtc: period.startUtc })` para gastos já inativos deixarem de somar **no período analisado** (não a partir de hoje).

## Balanço dos colaboradores (repasse · Consultório/Clínica)

Isolamento: tudo filtra `professionalUserId` (= tenant). Cada conta ADMIN define suas próprias %.

| Peça | Onde |
|------|------|
| % por Intra User | `IntraUser.commissionRateBps` (0–10000 = 0%–100%) |
| Períodos | `WEEK` / `FORTNIGHT` / `MONTH` — `resolveCollaboratorPeriod` em `collaborator-balance.ts` |
| Base do período | Sessões consumidas (`SessionConsumptionEvent`) com atendente = `evolution.attendingIntraUserId` **ou** `appointment.intraUserId`; valor = `PatientServiceSession.allocatedPriceCents` |
| Devido | `floor(base * bps / 10000)` — só em código, nunca na IA |
| Pago / saldo | `sum(CollaboratorPayout.amountCents)` no `periodKey`; saldo = max(0, devido − pago) |
| Lançamento | `FinancialTransaction` EXPENSE + `source=COLLABORATOR_PAYOUT` + `intraUserId` + `category=repasse` |
| Registro | `CollaboratorPayout` (snapshot de bps/base/due + FK ao lançamento) |
| Actions | `getCollaboratorBalanceReport`, `setIntraUserCommissionRate`, `recordCollaboratorPayout` — `requireFinanceAdmin` + `isClinica` |
| UI | Analisar → aba **Balanço dos colaboradores** — cabeçalho **Caixa / Produção / A pagar**; linha limpa por profissional; expandir = atendimentos + histórico de repasses (com **Estornar**); % no lápis; **Pagar saldo** / **Pagar todos**; badge «A pagar R$» na aba quando há saldo (mês corrente). |

Não confundir com «Atendimentos da equipe» (só rastreamento). Repasse = dinheiro que sai do caixa para o profissional.

## Despesas variáveis (duração obrigatória = 1 mês civil)

Regra inegociável: **todo gasto variável vale só no mês civil de `occurredAt`** (fuso `America/Sao_Paulo`). Não é template, não rematerializa, não atravessa o mês seguinte.

- Lançado em 24/09 → entra em **Analisar → Mês → setembro**. Em **outubro** some sozinho do relatório mensal (filtro `occurredAt ∈ [startUtc, endUtc)`).
- Trimestre/semestre/ano ainda somam o mês em que ocorreu, porque esses presets incluem setembro — nunca “carregam” o valor para outubro como se fosse fixo.
- **Não** criar `RecurringExpense` nem `source=RECURRING` para imprevisto. Sempre `FinancialTransaction` EXPENSE + `expenseNature=VARIABLE`.
- **Excluir** (`voidFinancialTransaction`): estorna e sai de Analisar no mesmo instante (correção se o valor estava errado ou o problema durou além do previsto).
- UI: `VariableExpensesPanel` lista o mês vigente + o mês anterior (já encerrado, não entra no líquido atual) com botão Excluir.
- Nunca inventar “desativar até certo dia” com duração > 1 mês. Se o imprevisto se repetir em outubro, o profissional lança **de novo** naquele mês.

## Períodos (`src/lib/finance/period.ts`)

- Presets `DAY/WEEK/MONTH/QUARTER/SEMESTER/YEAR`, fuso `America/Sao_Paulo` (Luxon), via `resolveFinancePeriod({ preset, anchorIso?, offset })`.
- `startUtc` inclusivo, **`endUtc` exclusivo** — consultar com `occurredAt >= start && occurredAt < end`.
- `previousFinancePeriod` para o comparativo (delta %).

## Agenda ↔ Evolução ↔ sessões (P0–P2)

Reconciliador: `src/lib/finance/reconcile-session.ts` + efeitos em `appointment-income.ts` / `appointments.ts` / `createPatientPurchase`.

| Prioridade | Regra |
|------------|--------|
| **P0** | Adiar consumo automático da evolução quando a venda consome a 1ª sessão (`deferAutomaticSessionConsumption` / `resumeDeferred…`); same-day civil com advisory lock |
| **P1** | Efeitos Agenda (consumo + receita) sequenciais; fuso da marcação na baixa |
| **P2** | Evolução com `appointmentId` não abre venda paralela; `consumeFirstSessionAt` exige `evolutionId` ou `originAppointmentId`; dia civil com evolução↔Agenda bloqueia standalone sem `originAppointmentId` |

Caixa:

- Pacote pago → INCOME com `purchaseId` (não duplica no COMPLETED do TREATMENT_PLAN)
- Consulta/retorno avulso → INCOME com `appointmentId` (`@unique`)
- Compra pendente → `hasIncomePayment` na ficha; registrar depois via `createFinancialTransaction({ purchaseId })`
- INCOME + `purchaseId` → `amountCents === agreedPriceCents`
- Anti-corrida: `pg_advisory_xact_lock` + índice único parcial `FinancialTransaction_purchase_id_income_uidx` (migration `20260728190000_*`)

## Ficheiros-chave

| Área | Caminho |
|------|---------|
| RBAC financeiro | `src/lib/finance/finance-rbac.ts` |
| Relatório (server-only) | `src/lib/finance/period-report.ts` |
| Caixa única do agente (UI) | `src/components/dashboard/finances/FinanceAgentBox.tsx` |
| Ficha paciente (vendas + pagar pendente) | `src/components/dashboard/finances/PatientServicesPanel.tsx` |
| Barra áudio/PDF por formulário | `src/components/dashboard/finances/FinanceFormIntakeToolbar.tsx` |
| Targets de extração | `src/lib/office-finance-extract-target.ts` |
| Extração IA (envelope) | `src/lib/office-finance-ai-extract.ts` |
| Datas PT (listas/mês) | `src/lib/finance/portuguese-session-dates.ts` |
| Pagamento + parcelas PT | `src/lib/finance/portuguese-payment.ts` |
| Rota extract | `src/app/api/office-finance/extract/route.ts` |
| Worker extract assíncrono | `src/lib/office-finance-job-worker.ts` |
| Relatório por período (UI) | `src/components/dashboard/finances/FinancePeriodReport.tsx` |
| Gastos fixos CRUD (UI) | `src/components/dashboard/finances/RecurringExpensesPanel.tsx` |
| Gastos variáveis (1 mês) | `src/components/dashboard/finances/VariableExpensesPanel.tsx` |
| Balanço colaboradores | `src/lib/finance/collaborator-balance.ts` + `collaborator-balance-report.ts` + `CollaboratorBalancePanel.tsx` |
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
| Reconcílio de sessões | `src/lib/finance/reconcile-session.ts` |
| Receita na conclusão Agenda | `src/lib/finance/appointment-income.ts` |
| Financeiro na Agenda (FAB) | `src/server/services/appointment-finance.ts` |
| Server actions (caixa, vendas, fixos) | `src/app/actions/clinic-finances.ts` |
| Fiscal | `src/app/actions/fiscal-*.ts` |
| Match plano comercial (evolução) | `src/lib/evolution-commercial-plan.ts` |
| Schema/migration | `prisma/schema.prisma`, `20260728190000_finance_purchase_income_unique/` |
| QA caixa↔agenda | `npm run qa:finance` / `npm run test:finance` |
| Suite diária (qualidade contínua) | `npm run test:finance-daily` — ver secção abaixo |
| Smoke staging | `npm run smoke:finance-staging` |
| Espaços de Serviços | **Consultório/Clínica only** — `docs/SERVICE-SPACES.md`, `canUseServiceSpaces`, `ServiceSpace` |

## Espaços de Serviços (Consultório / Clínica)

Salas/unidades com catálogo e caixa próprios; visão **Todos** agrega.

- Gate: `canUseServiceSpaces` (≠ `canUseOfficeFinance` — Premium individual **não** tem)
- Actions: `src/app/actions/service-spaces.ts`
- UI: `FinanceSpaceSwitcher`, `ServiceSpacesConfigPanel` (aba Configurar)
- FKs: `Appointment`, `ProfessionalService`, `PatientServicePurchase`, `FinancialTransaction`, `RecurringExpense`

## Qualidade contínua (suite diária)

Espelha a suite de áudio longo (`evolucao-audio-testes-diarios`).

| Canal | Como |
|-------|------|
| **Vercel** | Cron `GET /api/cron/finance-daily-tests` às **04:30 UTC** (`vercel.json`; após áudio às 04:00) |
| **Self-hosted** | `startFinanceDailyScheduler()` em `instrumentation.ts` (`FINANCE_DAILY_AUTO=0` desliga) |
| **Manual** | `FINANCE_DAILY_FORCE=1 npm run test:finance-daily` |

Checks (ordem):

1. Unitários finance (RBAC + P2 + security + sim manual)
2. `qa-finance-caixa-vinculo` (caixa↔agenda)
3. `test-finance-patient-agenda-flow` (paciente↔agenda)
4. Smoke staging: venda → agenda → COMPLETED → caixa → NFS-e opcional (`FINANCE_SMOKE_NFSE=1`; live `FINANCE_SMOKE_NFSE_LIVE=1`)

Código: `src/lib/finance-daily/*`, histórico `FinanceDailyRun`, docs `docs/FINANCE-DAILY-SUITE.md`.

Env úteis: `FINANCE_DAILY_FORCE`, `FINANCE_DAILY_AUTO=0`, `FINANCE_SMOKE_STAGING=0`, `CRON_SECRET`.

## Modelo de dados (novidades)

- **`RecurringExpense`** — gasto fixo salvo.
- **`FinancialTransaction`** ganhou `expenseNature` (FIXED/VARIABLE), `category`, `source` (MANUAL/AUDIO/PHOTO/AGENT/RECURRING), `recurringExpenseId`, `periodKey` + único `(recurringExpenseId, periodKey)`.
- Unicidade parcial: **uma INCOME por `purchase_id`** (SQL; ver migration).
- Enums: `ExpenseNature`, `FinancialEntrySource`, `RecurringExpenseFrequency`.
- **`FinanceAgentJob`** — fila assíncrona do agente (áudio longo; mesmo enum `EvolutionProcessingJobStatus`); payload pode incluir `allowPeriodReport`.

## Vínculo unificado paciente ↔ agenda ↔ evolução

- A ficha do paciente usa `PatientServicesPanel`: texto/áudio/foto apenas
  preenchem um rascunho de venda; a confirmação chama `createPatientPurchase` (`requirePatientServicesManage`).
- Compras pendentes: badge + ação «Registrar pagamento» → `createFinancialTransaction` com `purchaseId`.
- `PatientServicePurchase` é o contrato comercial; `FinancialTransaction` é o
  caixa; `PatientServiceSession` + `SessionConsumptionEvent` controlam realização.
- Vendas manuais usam `idempotencyKey`; vendas da Agenda usam também
  `originAppointmentId`, impedindo uma segunda venda/receita para o mesmo slot.
- Ao concluir a Agenda, o reconciliador prioriza `patientServiceSessionId` do
  slot e serializa Agenda/Evolução por paciente/dia.
- Uma sessão só pode ter um `SessionConsumptionEvent` (restrição única no banco).
- Evolução fora da Agenda pode sugerir serviço do catálogo, mas exige confirmação
  e nunca presume pagamento (checkbox «Pagamento já recebido»).

## Server actions (contrato a não quebrar)

- `getFinancePeriodReport({ preset, anchorIso?, offset? })` → `{ totals(grossIncome/fixedExpense/variableExpense/totalExpense/net), previous(delta%), byCategory, byMethod, topPatients, timeseries }`. Materializa fixos **antes** de somar. **ADMIN only.**
- `upsertRecurringExpense | listRecurringExpenses | setRecurringExpenseActive | deleteRecurringExpense` — ADMIN.
- `createPatientPurchase` — `requirePatientServicesManage` (ADMIN ou MEMBER liberado); opcional `registerIncomePayment`, `consumeFirstSessionAt` + `evolutionId`.
- `createFinancialTransaction` aceita `expenseNature/category/source` (despesa default = VARIABLE; receita ignora natureza). Com `purchaseId`+INCOME: valor = `agreedPriceCents`, no máximo uma entrada.
- `listFinancialTransactions` aceita `kind` + `expenseNature` (ADMIN) para listar só variáveis do mês.
- Gasto variável: duração **obrigatória de 1 mês civil** — ver secção acima. Não persistir vigência maior.

## Segurança (alinhado a `security-gold-standard`)

- Tudo via Server Actions/route autenticadas + **Zod** + `sanitizeText`; nunca Supabase REST no cliente.
- **Plano:** `canUseOfficeFinance` (Premium+) em `getFinanceAccess`, `clinic-finances.ts`, fiscal-* e rotas `/api/finance-agent` + `/api/office-finance/*` — ver skill [`plan-access-gates`](../plan-access-gates/SKILL.md).
- **RBAC:** `finance-rbac.ts` — ver secção acima.
- UI: `PremiumFeatureUpsellScreen` na página; menu ☰ oculta `/dashboard/finances` quando bloqueado; MEMBER vê abas restritas (`FinanceTabNav`).
- `RecurringExpense` tem **RLS deny-by-default** (migration), como as demais tabelas financeiras.
- `/api/finance-agent` está em `SENSITIVE_API_PREFIXES` (`proxy.ts`) e usa rate limit de IA / billing.
- Anexos (foto/PDF) no extrator: Profissional+ **quando** o usuário já tem Premium+ (módulo liberado).

### Pendências Low / Info (auditoria)

Resolvidas:
- Webhook Notaas fail-closed em produção sem `NOTAAS_WEBHOOK_SECRET`
- Zod nos IDs de `previewNfseForTransaction`, `refreshNfseDocumentStatus`, `getPatientFiscalSummary`
- UI MEMBER: sem venda/despesa; agente só confirma INCOME; intake restrito a entradas

Anteriormente: escopo de pacientes no agente; Zod em `listFiscalTransactions`; `agreedPriceCents.min(1)` com `registerIncomePayment`.

### Anti-duplicação Agenda (M1/M2)

- `registerAppointmentCashIncome`: bloqueia se já existe `originatedPurchase` (com ou sem INCOME).
- `assertOriginAppointmentAllowsNewPurchase`: bloqueia nova venda se a marcação já tem `FinancialTransaction` INCOME (`appointmentId`).

### Agente (M3/M4)

- `recurringExpense` no prompt só quando `allowPeriodReport` (ADMIN).
- `POST /api/finance-agent` exige perfil Intra User (`getPatientAccessScope` + `PROFILE_REQUIRED_ERROR`), igual ao extract.

## Checklist ao alterar esta feature

1. Mudou enums/campos financeiros → editar `schema.prisma` **e** criar migration + `npx prisma generate` (aplicar com `prisma migrate deploy`).
2. Mudou cálculo de período → só em `period.ts` / `period-report.ts` (nunca no prompt).
3. Mudou intenções/campos do agente → `financeAgentOutputSchema` + prompt em `agent.ts` + draft/confirm em `FinanceAgentBox.tsx`.
4. Mudou extração por formulário → `office-finance-ai-extract.ts` + `extractTarget` + `applyFinanceExtractionEnvelope` em `page.tsx` / `RecurringExpensesPanel.tsx`.
5. Mudou modelo DeepSeek → `DEEPSEEK_MODEL` no `.env` (não hard-code); transcrição multimodal continua no Gemini.
6. Mudou RBAC → `finance-rbac.ts` + actions fiscais/caixa + `allowPeriodReport` no agente.
7. Atualizar **esta skill** se o diagrama/ficheiros mudarem.
8. Rodar `npm run test:finance` e `npm run qa:finance` após mudanças de caixa/sessões.
9. Mudanças no vínculo caixa/agenda → validar com `FINANCE_DAILY_FORCE=1 npm run test:finance-daily` (ou smoke isolado).

## Skills relacionadas

- Matriz de planos e bloqueios: [`plan-access-gates`](../plan-access-gates/SKILL.md)
- Áudio assíncrono e MediaRecorder: [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md)
- Hub paciente (agenda ↔ evolução ↔ chat): [`patient-cross-feature-hub`](../patient-cross-feature-hub/SKILL.md)
- Consumo de sessões de pacote (agenda/evolução): mesma página, ver `src/lib/finance/reconcile-session.ts`.
