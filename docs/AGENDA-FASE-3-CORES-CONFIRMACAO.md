# Agenda — Fase 3: Cores de confirmação

**Status:** implementado (`20260615160000_appointment_confirmation_status`).

## Objetivo

Nos planos **Starter** e **Pro**, cada marcação na grade semanal usa cor conforme o estado de confirmação do paciente/evento, com fluxo rápido no próprio card.

## Estados e cores

| Estado | Cor do card | Rótulo |
|--------|-------------|--------|
| `PENDING_CONFIRMATION` | **Amarelo** | Falta confirmar |
| `CONFIRMED` | **Verde** | Confirmado |

- **Padrão** em criação manual, por áudio ou por foto: amarelo (`PENDING_CONFIRMATION`).
- Plano **FREE**: cards permanecem cinza (sem cores nem fluxo de confirmação); o campo é gravado no banco para consistência.

## Intake por voz/foto

O modelo pode preencher `confirmationStatus` por item:

- `"PENDING_CONFIRMATION"` — quando o profissional disser que falta/faltam confirmar.
- `"CONFIRMED"` — quando disser que já está/estão confirmado(s).
- Omitir → servidor assume amarelo.

## Interação no card (Starter+)

Apenas marcações **agendadas** e **amarelas**:

1. **Hover ou clique** no card → *"Podemos confirmar esse paciente/evento?"*
   - **Sim** → verde (`CONFIRMED`)
   - **Não** → *"Deseja excluir essa marcação?"*
     - **Sim** → cancela/remove a marcação
     - **Não** → fecha o painel e mantém amarelo

O ícone ✕ no canto continua a remover com confirmação do browser (atalho).

Cards **verdes** não exibem esse fluxo.

## Plano

- `canUseAgendaConfirmationColors()` em `plan-limits.ts` — `isStarterOrAbove`.
- Exposto em `getMyPlanLimits()` como `canUseAgendaConfirmationColors`.

## Google Calendar

Estado de confirmação **não** sincroniza com o Google (workflow interno AI.Evolui).

## Arquivos principais

- `prisma/schema.prisma` — enum `AppointmentConfirmationStatus`
- `src/lib/appointment-confirmation.ts` — labels, cores, default
- `src/components/dashboard/AgendaWeekAppointmentCard.tsx` — UI do card + fluxo
- `src/server/services/appointments.ts` — CRUD
- `src/lib/scheduling-*` — intake por voz

## Deploy

```bash
npx prisma migrate deploy
```

## Próxima fase

- **Fase 5:** projeção financeira na agenda
