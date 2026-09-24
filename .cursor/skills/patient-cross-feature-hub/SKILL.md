---
name: patient-cross-feature-hub
description: >-
  Hub de integração do paciente entre Agenda, Consultório Financeiro, Evolução
  e Chat clínico: dados clínicos, frequência, confirmação/ausência e pagamento
  compartilhados via Patient e FKs. No chat, agenda/financeiro só sob demanda
  por termos explícitos do profissional. Usar ao alterar Appointment, Evolution,
  FinancialTransaction, PatientServicePurchase/Session, saveEvolution,
  updatePatientSummary, buildPatientContextForChat, agenda-finance-chat-triggers,
  reconcile-session, appointment-finance ou fluxos que cruzem as quatro features.
  Gatilhos: integração agenda financeiro, fluxo paciente, não quebrar contexto,
  marcar realizada receita, evolução do slot, consumo de pacote, chat agenda pagamento.
---

# Hub do paciente — Agenda + Financeiro + Evolução + Chat

## Objetivo

Garantir que **todas as informações do paciente** (clínicas, frequência de atendimento, confirmação/ausência, pagamento e sessões de pacote) **circulem de forma coerente** entre Agenda, Financeiro, Evolução e Chat clínico — sem duplicar fontes de verdade nem quebrar efeitos colaterais já modelados.

## Princípio inegociável

**`Patient` é o hub.** Agenda, financeiro, evoluções e chat **nunca** mantêm cópias autónomas de identidade ou prontuário. Cada feature lê/escreve **campos próprios** ligados por FK; efeitos cruzados passam por **funções de integração no servidor** (nunca no cliente, nunca via Supabase REST).

```
                    ┌─────────────────────────────────────┐
                    │            Patient                  │
                    │  clínico derivado · lastVisit       │
                    │  clinicalSummary · highlights     │
                    └──────────┬──────────────────────────┘
         ┌─────────────────────┼─────────────────────┐
         │                     │                     │
    Appointment            Evolution          PatientServicePurchase
    visitKind · status     content · tags          └── PatientServiceSession
    priceCents · link      appointmentId?               └── SessionConsumptionEvent
         │                     │                     │
         └──────────┬──────────┴──────────┬──────────┘
                    │                     │
         FinancialTransaction      buildPatientContextForChat
         (AGENDA · purchase)       (lê resumo + evoluções + exames)
```

## Dimensões de informação (o que significa “compartilhado”)

| Dimensão | Onde vive | Quem escreve | Quem lê |
|----------|-----------|--------------|---------|
| **Clínico** | `Evolution.*`, `Patient.clinicalSummary`, `clinicalCaseHighlights`, `PatientMetric`, `PatientExam` | Evolução (`saveEvolution`, `updatePatientSummary`) | Ficha, Chat (`buildPatientContextForChat`) |
| **Frequência / plano** | `Appointment` (lote `intervalDays`), `PatientServiceSession.sequence`, `visitKind=TREATMENT_PLAN` | Agenda (`generateTreatmentPlanAppointments`, booking) | Agenda UI, projeção financeira |
| **Confirmação / “falta”** | `Appointment.confirmationStatus`, `Appointment.status` | Agenda (manual, confirmação) | Cores na agenda, relatórios `COMPLETED` |
| **Pagamento / caixa** | `FinancialTransaction`, `PatientServicePurchase`, `Appointment.priceCents`, `financialTransactionId` | Financeiro + efeitos ao concluir marcação | Financeiro, projeção agenda (`buildAgendaFinanceProjection`) |
| **Sessões de pacote** | `PatientServiceSession.status`, `SessionConsumptionEvent` | Venda (`createPatientPurchase`); consumo (`reconcile-session`) | Agenda (link sessão ↔ slot), financeiro |

**Importante:** não existe enum `NO_SHOW`. “Falta de comparecimento” ≈ `CANCELLED` ou não marcar `COMPLETED`. Amarelo na agenda = **`PENDING_CONFIRMATION`** (ainda não confirmou presença), não ausência clínica.

## Pipeline cross-feature (ordem canónica)

### 1. Marcação → Evolução
```
Agenda card / ?appointmentId=
  → Marcar realizada (COMPLETED) — ainda sem ficha clínica se era placeholder
  → getAppointmentEvolutionBootstrap (exige COMPLETED)
  → /dashboard/new-evolution (aviso de nome similar se placeholder/homónimo)
  → saveEvolution({ appointmentId, linkedPatientId? })
       → promote agendaOnly→false OU link clínico OU create clínico
       → Evolution.appointmentId
       → onEvolutionRecorded
       → updatePatientSummary (async) → alimenta Chat
```

Só «Marcar realizada» **não** promove placeholder nem cria ficha em Pacientes.

### 2. Marcação realizada → Financeiro (avulso/retorno)
```
updateAppointmentForUser(status: COMPLETED)
  → runAppointmentCompletionFinanceEffects
       → registerAppointmentCashIncome (visitKind UNIQUE_CONSULTATION | RETURN)
       → tryConsumePendingSessionForPatient (pacote, se aplicável)
```
Idempotência: `FinancialTransaction.appointmentId` único; `SessionConsumptionEvent.appointmentId` único.

Além dessas chaves, vendas cross-channel usam
`PatientServicePurchase(professionalUserId, idempotencyKey)` e vendas originadas
na Agenda têm `originAppointmentId` único. `SessionConsumptionEvent.sessionId`
também é único: uma mesma sessão nunca pode receber duas baixas.

### 3. FAB agenda → Financeiro manual
```
registerAgendaAppointmentFinanceForUser
  → register_income | single_sale | package_sale
  → createPatientPurchase (venda)
  → linkFirstPendingSessionFromPurchaseToAppointment (pacote)
```

### 4. Evolução → plano ativo (Serviços/Fiscal + caixa)
```
saveEvolution({ attendanceDate = hoje ou data extraída (dataAtendimento) })
  → onEvolutionRecorded(evolutionDate)
       → tenta FIFO no plano PACKAGE com sessão pendente (senão qualquer compra)
       → SessionConsumptionEvent(source=EVOLUTION_RECORDED, evolutionId)
       → devolve sessão N de M + se o plano já tem INCOME
  → UI: toast + modal «Ver Serviços/Fiscal» / «Registrar entrada» se pendente
```
Não cria receita automaticamente só por evoluir (pacote já pago não pode duplicar caixa).
Se o plano não tem INCOME, a pendência já aparece em Serviços/Fiscal e em Analisar.

Idempotente por `evolutionId` (e por `appointmentId` no par Agenda+Evolução). Duas evoluções no mesmo dia debitam duas sessões.

Consultório/Clínica: `Evolution.attendingIntraUserId` + painel ADMIN «Atendimentos da equipe» no financeiro.

### 5. Evolução → Chat
```
saveEvolution → updatePatientSummary
  → Patient.clinicalSummary, clinicalCaseHighlights, metrics, lastVisit
runClinicalChatRequest → buildPatientContextForChat (sempre)
  → exige evolutionCount >= 1
runClinicalChatRequest → detectAgendaFinanceChatTriggers (só se termos explícitos)
  → buildAgendaFinanceContextForChat → blocos AGENDA / FINANCEIRO na mensagem atual
```

**Agenda e financeiro no chat:** **nunca** entram no contexto padrão. Só quando o profissional usa termos explícitos (ex.: «próxima consulta», «pagamento», «sessões pendentes») — ver [`agenda-finance-chat-triggers.ts`](../../../src/lib/clinical-chat/agenda-finance-chat-triggers.ts) e skill [`clinical-chat-patient-context`](../clinical-chat-patient-context/SKILL.md).

## Regras ao alterar código (checklist)

Copie e marque antes de mergear mudanças que toquem mais de uma feature:

```
Integração paciente:
- [ ] FKs: toda entidade nova liga a Patient (e userId do profissional)?
- [ ] Escrita clínica longa passou por sanitizeText?
- [ ] Server Action / route autenticada + Zod?
- [ ] Concluir marcação chama runAppointmentCompletionFinanceEffects (ou justificativa explícita)?
- [ ] Evolução com appointmentId dispara onEvolutionRecorded + updatePatientSummary?
- [ ] Consumo de pacote usa reconcile-session (FIFO, 1 auto/dia/paciente)?
- [ ] Evolução com plano ativo devolve sessionConsumption (N de M + status do caixa)?
- [ ] Receita avulsa não duplica (appointmentId único)?
- [ ] Chat: se alterou campos lidos por buildPatientContextForChat, atualizou prompt/limites?
- [ ] Placeholder agendaOnly não aparece em listas clínicas/financeiras?
- [ ] Marcação nova (voz/manual) NÃO cria ficha clínica — só `agendaOnly`?
- [ ] Ficha clínica só na evolução a partir de marcação **Realizada** (promote ou link + aviso similar)?
- [ ] Testes em src/lib/* para lógica pura (reconcile, package-link, projection)?
```

## Estender sem quebrar o fluxo

| Quer adicionar… | Faça em… | Evite |
|-----------------|----------|-------|
| Dado clínico no Chat | `build-patient-context.ts` + budget constants | Query paralela só na UI do chat |
| Agenda/financeiro no Chat | `agenda-finance-chat-triggers.ts` + `build-agenda-finance-context-for-chat.ts` | Incluir no contexto padrão sem gatilho por termos |
| Novo gatilho financeiro na agenda | `appointment-income.ts` ou `appointment-finance.ts` | `createFinancialTransaction` direto na UI |
| Novo tipo de visita | `visitKind` + `isCashVisitKind` / `isPlanVisitKind` | Hardcode de preço só na UI |
| Resumo pós-evolução | `updatePatientSummary` em `patient.ts` | Segundo pipeline de resumo paralelo |
| Intake voz agenda | `scheduling-booking.ts` + `appointment-service-resolve.ts` | Criar Patient sem userId |

Se o Chat passar a ler agenda ou financeiro, **documentar na secção correspondente de [reference.md](reference.md)** e manter **somente leitura agregada** (sem PII extra desnecessária).

## Ficheiros-chave de integração

| Papel | Caminho |
|-------|---------|
| Hub clínico (save + resumo) | `src/app/actions/patient.ts` — `saveEvolution`, `updatePatientSummary` |
| Link evolução ↔ slot | `src/server/services/appointment-evolution-link.ts` |
| Efeitos financeiros ao concluir | `src/lib/finance/appointment-income.ts` — `runAppointmentCompletionFinanceEffects` |
| Consumo de sessões | `src/lib/finance/reconcile-session.ts` — `onEvolutionRecorded`, `tryConsumePendingSessionForPatient` |
| FAB financeiro na agenda | `src/server/services/appointment-finance.ts`, `AgendaAppointmentFinanceFab.tsx` |
| Serviços na ficha do paciente | `src/components/dashboard/finances/PatientServicesPanel.tsx` |
| Liga pacote → 1.ª sessão | `src/lib/appointment-package-link.ts` |
| Projeção semanal (read-only) | `src/lib/agenda-finance-projection.ts` |
| Contexto Chat (clínico) | `src/lib/clinical-chat/build-patient-context.ts` |
| Chat agenda/financeiro sob demanda | `src/lib/clinical-chat/agenda-finance-chat-triggers.ts`, `build-agenda-finance-context-for-chat.ts` |
| Booking intake | `src/lib/scheduling-booking.ts` |
| Schema | `prisma/schema.prisma` — `Patient`, `Appointment`, `Evolution`, `FinancialTransaction`, `PatientServicePurchase`, `PatientServiceSession`, `SessionConsumptionEvent` |

## Documentação de fases (agenda ↔ financeiro)

- `docs/AGENDA-FASE-1-EVOLUIR-DO-SLOT.md` — evolução a partir do slot
- `docs/AGENDA-FASE-2-CONSULTA-RICA.md` — visitKind, priceCents, sessão
- `docs/AGENDA-FASE-3-CORES-CONFIRMACAO.md` — confirmationStatus
- `docs/AGENDA-FASE-4-LOTE-TRATAMENTO-PLANO.md` — frequência / lote
- `docs/AGENDA-FASE-5-PROJECAO-FINANCEIRA.md` — projeção
- `docs/AGENDA-FINANCEIRO-CONSULTA-AVULSA.md` — receita automática
- `docs/AGENDA-SERVICO-UNIFICADO.md` — catálogo + FAB + auto-link pacote

## Skills relacionadas (detalhe por feature)

- Agenda: [`agenda-profissional-brasil-google`](../agenda-profissional-brasil-google/SKILL.md)
- Financeiro: [`consultorio-financeiro`](../consultorio-financeiro/SKILL.md)
- Evolução (áudio): [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md)
- Resumo / tópicos: [`evolution-clinical-case-highlights`](../evolution-clinical-case-highlights/SKILL.md), [`evolution-professional-action-items`](../evolution-professional-action-items/SKILL.md)
- Chat: [`clinical-chat-patient-context`](../clinical-chat-patient-context/SKILL.md)

## Referência detalhada

Matriz completa leitura/escrita, enums e diagrama Mermaid: [reference.md](reference.md)
