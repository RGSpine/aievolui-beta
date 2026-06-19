# Agenda — Fase 4: Gerador em lote (tratamento/plano + financeiro)

**Status:** implementado.

## Objetivo

A partir de uma venda de **pacote** ou consulta com sessões pendentes no **financeiro** (`PatientServicePurchase` + `PatientServiceSession`), gerar automaticamente N marcações na agenda — cada uma com:

- `visitKind = TREATMENT_PLAN`
- `patientServiceSessionId` vinculado à sessão financeira pendente
- `priceCents` = `allocatedPriceCents` da sessão
- `confirmationStatus = PENDING_CONFIRMATION` (amarelo, Starter+)
- Push opcional para Google Calendar (sem dados financeiros internos)

## Integração financeira

| Financeiro | Agenda (lote) |
|------------|----------------|
| `PatientServicePurchase` (venda no financeiro / agente) | Origem da lista de planos geráveis |
| `PatientServiceSession` `PENDING` sem `appointment` | Uma marcação por sessão, em ordem `sequence` |
| `allocatedPriceCents` | `Appointment.priceCents` |
| Consumo ao marcar realizada / evolução | Inalterado (`reconcile-session`) — só após atendimento |

Sessões já **consumidas**, **canceladas** ou **já ligadas** a outra marcação são ignoradas.

## Fluxo na UI

Painel **“Gerar marcações do tratamento/plano”** na agenda (`AgendaTreatmentPlanBatchPanel`):

1. Lista compras com sessões pendentes sem horário (filtro opcional por paciente)
2. Primeira data + horário + duração + intervalo em dias (padrão 7 = semanal)
3. Gera todas as marcações numa transação; falha se houver conflito em qualquer slot

**Plano:** Starter+ (mesmo gate do intake por voz — `canUseAgendaIntake`).

## API / servidor

- `listTreatmentPlanBatchCandidates(patientId?)` — server action
- `generateTreatmentPlanAppointments(input)` — server action
- Lógica: `src/lib/appointment-treatment-plan-batch.ts`, `src/server/services/appointment-batch.ts`

### Input (Zod)

```ts
{
  purchaseId: string;
  firstStartAt: Date;
  durationMinutes?: number; // default 60
  intervalDays?: number;    // default 7
  timezoneAtBooking?: string;
  careSetting?: ...;
  notes?: string | null;
  maxSessions?: number;     // opcional, cap
}
```

## Testes

```bash
npm run test:appointment-libs   # inclui appointment-treatment-plan-batch.test.ts
```

## Roadmap agenda

Fases 1–5 concluídas — ver `docs/AGENDA-FASE-5-PROJECAO-FINANCEIRA.md`.
