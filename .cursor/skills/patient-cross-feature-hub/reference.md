# Referência — Hub do paciente (Agenda · Financeiro · Evolução · Chat)

## Modelo de dados (cadeias)

```
Patient
├── appointments[]           → Appointment
├── evolutions[]             → Evolution
├── patientServicePurchases[] → PatientServicePurchase
│     └── sessions[]         → PatientServiceSession
├── financialTransactions[]  → FinancialTransaction
├── exams[]                  → PatientExam
├── visualMetrics[]          → PatientMetric
└── chatSession?             → PatientChatSession → messages[]

Appointment
├── patientId (FK)
├── patientServiceSessionId? (unique) — sessão do pacote ligada ao slot
├── professionalServiceId?   — catálogo unificado
├── evolution? (1:1)         — Evolution.appointmentId
├── financialTransaction? (1:1) — receita avulsa AGENDA
└── sessionConsumptionEvents[]

Evolution
├── patientId (FK)
└── appointmentId? (unique)  — slot de origem

FinancialTransaction
├── patientId?
├── purchaseId?              — venda de pacote/avulsa
├── appointmentId? (unique)  — receita consulta realizada
└── patientServiceSessionId? — receita por sessão (quando aplicável)

SessionConsumptionEvent
├── appointmentId? (unique)
├── evolutionId? (unique)
└── patientServiceSessionId
```

## Enums que cruzam features

| Enum | Valores relevantes | Feature |
|------|-------------------|---------|
| `AppointmentStatus` | `SCHEDULED`, `COMPLETED`, `CANCELLED` | Agenda, gatilho financeiro |
| `AppointmentConfirmationStatus` | `PENDING_CONFIRMATION`, `CONFIRMED` | Agenda (UI amarelo/verde) |
| `AppointmentVisitKind` | `UNIQUE_CONSULTATION`, `RETURN`, `TREATMENT_PLAN` | Agenda + caixa automático |
| `PatientServiceSessionStatus` | `PENDING`, `CONSUMED` | Pacote |
| `FinancialEntrySource` | `MANUAL`, `AGENDA`, `AGENT`, `RECURRING`, … | Financeiro |
| `SessionConsumptionSource` | `APPOINTMENT_COMPLETED`, `EVOLUTION_RECORDED`, `MANUAL` | reconcile-session |

## Matriz leitura / escrita por feature

### Agenda (`/dashboard/agenda`)

| Dado | Lê | Escreve |
|------|-----|---------|
| Identidade paciente | `Patient.name`, `agendaOnly` | Cria `Patient` mínimo via booking |
| Clínico | Notas do slot, `hasEvolution` | — |
| Frequência | Sessões pendentes, lote `intervalDays` | N × `Appointment` com `patientServiceSessionId` |
| Confirmação | `confirmationStatus` | Atualiza status/confirmação |
| Pagamento | `priceCents`, projeção | Indireto via conclusão → financeiro |
| Sessão pacote | `PatientServiceSession` PENDING | `patientServiceSessionId` no slot |

### Financeiro (`/dashboard/finances`)

| Dado | Lê | Escreve |
|------|-----|---------|
| Identidade | `Patient` (listas, vendas) | — |
| Pagamento | `ProfessionalService`, `Appointment` (FAB) | `FinancialTransaction`, `PatientServicePurchase` |
| Sessões | Sessões PENDING do paciente | `SessionConsumptionEvent`, status CONSUMED |
| Clínico | — | — |

### Evolução (`/dashboard/new-evolution`, ficha)

| Dado | Lê | Escreve |
|------|-----|---------|
| Bootstrap slot | `getAppointmentEvolutionBootstrap` | `Evolution`, `appointmentId` |
| Clínico | Ficha paciente | `content`, `tags`, `clinicalMeta`, actions, handout |
| Paciente agregado | — | `lastVisit`, `age`, `diagnosis`; async `clinicalSummary`, highlights, `metrics` |
| Agenda | Slot se `appointmentId` | `Appointment.status = COMPLETED` |
| Financeiro | — | Via `runAppointmentCompletionFinanceEffects`, `onEvolutionRecorded` |

### Chat clínico (`/dashboard/clinical-chat`)

| Dado | Lê | Escreve |
|------|-----|---------|
| Clínico | `clinicalSummary`, highlights, evoluções, exames, métricas | — |
| Histórico chat | `PatientChatMessage` | Mensagens user/assistant |
| Agenda | **Sob demanda** — se termos em `agenda-finance-chat-triggers.ts` | — |
| Financeiro | **Sob demanda** — idem (pagamento, pacote, sessões, caixa) | — |
| Frequência / faltas | **Sob demanda** — via bloco agenda (status, confirmação) | — |

**Pré-requisito:** `evolutionCount >= 1`. Contexto clínico **sempre**; agenda/financeiro **só com gatilho explícito** na pergunta atual.

## Gatilhos e funções (mapa completo)

| Evento | Função | Ficheiro |
|--------|--------|----------|
| Marcação → COMPLETED | `runAppointmentCompletionFinanceEffects` | `appointment-income.ts` |
| Evolução salva | `onEvolutionRecorded` | `reconcile-session.ts` |
| Evolução salva | `updatePatientSummary` | `patient.ts` |
| Evolução + slot SCHEDULED | Completa marcação + financeiro | `patient.ts` → `saveEvolution` |
| FAB registrar caixa | `registerAgendaAppointmentFinanceForUser` | `appointment-finance.ts` |
| Venda pacote na agenda | `linkFirstPendingSessionFromPurchaseToAppointment` | `appointment-package-link.ts` |
| Venda manual | `createPatientPurchase` | `clinic-finances.ts` |
| Consumo manual sessão | `consumeServiceSessionManual` | `clinic-finances.ts` |
| Lote tratamento | `generateTreatmentPlanAppointments` | `appointment.ts` |
| Intake voz/OCR | `bookAppointmentsFromItems` | `scheduling-booking.ts` |
| Relatório comparecimento | `last_week_attended`, `last_month_attended` | `agenda-reports.ts` |

## Idempotência e invariantes

1. **Uma receita avulsa por marcação:** `FinancialTransaction.appointmentId` @unique.
2. **Um consumo por marcação/evolução:** `SessionConsumptionEvent.appointmentId` / `evolutionId` @unique.
3. **Máx. 1 consumo automático por paciente por dia civil** (fuso `America/Sao_Paulo` ou TZ profissional): `tryConsumePendingSessionForPatient`.
4. **FIFO de sessões pendentes** — não assume que a sessão já ligada ao slot é a consumida.
5. **`updatePatientSummary` é async** após save — Chat pode estar ligeiramente desatualizado segundos após evolução (aceitável; não duplicar sync bloqueante na UI).

## Fluxo Mermaid (visão integrada)

```mermaid
flowchart TB
  subgraph PatientHub["Patient (hub)"]
    P[Patient]
  end

  subgraph Agenda
    A[Appointment]
  end

  subgraph Evolucao
    E[Evolution]
    US[updatePatientSummary]
  end

  subgraph Financeiro
    FT[FinancialTransaction]
    PUR[PatientServicePurchase]
    PSS[PatientServiceSession]
    SCE[SessionConsumptionEvent]
  end

  subgraph Chat
    BC[buildPatientContextForChat]
  end

  P --> A
  P --> E
  P --> PUR
  A -->|COMPLETED| RCE[runAppointmentCompletionFinanceEffects]
  RCE --> FT
  RCE --> SCE
  E -->|appointmentId| A
  E --> RCE
  E --> OER[onEvolutionRecorded]
  OER --> SCE
  SCE --> PSS
  PUR --> PSS
  E --> US
  US -->|clinicalSummary highlights| P
  P --> BC
  E --> BC
```

## Anti-patterns (quebram o fluxo)

| ❌ Evitar | ✅ Fazer |
|----------|---------|
| Gravar `FinancialTransaction` na UI React | Server Action + Zod em `clinic-finances.ts` |
| Marcar COMPLETED sem efeitos financeiros | Sempre via `updateAppointmentForUser` ou `saveEvolution` |
| Segundo resumo clínico paralelo ao Gemini | Estender `updatePatientSummary` |
| Chat buscar evoluções com fetch cliente Supabase | `buildPatientContextForChat` no servidor |
| Incluir agenda/financeiro no contexto padrão do chat | `detectAgendaFinanceChatTriggers` + bloco só na mensagem gatilhada |
| Criar paciente sem `userId` | `resolveOrCreatePatientForBooking` |
| Duplicar preço só no front (ignorar `priceCents`) | Fonte: catálogo / marcação / venda |
| Tratar `PENDING_CONFIRMATION` como falta clínica | Documentar como confirmação de presença |

## Testes de regressão recomendados

| Área | Ficheiro de teste |
|------|-------------------|
| Consumo / pacote | `appointment-package-link.test.ts` |
| Projeção agenda | `agenda-finance-projection.test.ts` |
| Resolve serviço catálogo | `appointment-service-resolve.test.ts` |
| Booking | `scheduling-booking.test.ts` |
| Visit meta / visitKind | `appointment-visit-meta.test.ts`, `appointment-service-meta.test.ts` |

Ao alterar `reconcile-session.ts` ou `appointment-income.ts`, adicionar ou atualizar testes unitários correspondentes.
