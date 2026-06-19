# Agenda — Fase 2: Consulta rica

**Status:** implementado no código (migração `20260615140000_appointment_visit_meta`).

## Objetivo

Enriquecer cada marcação com tipo de atendimento, modalidade/local, valor opcional, observações e vínculo opcional a uma sessão de **tratamento/plano** do financeiro — com terminologia multi-profissão e sincronização seletiva com o Google Calendar.

## Terminologia (vs. NURA)

| NURA / rascunho anterior | AI.Evolui |
|--------------------------|-----------|
| Sessão única | **Consulta única** (`UNIQUE_CONSULTATION`) |
| Frequência / pacote | **Tratamento/plano** (`TREATMENT_PLAN`) |
| — | **Retorno** (`RETURN`) |
| Área de atuação (ortopedia…) | **Não incluído** (específico de fisio) |

## Modalidade / local (`AppointmentCareSetting`)

| Valor | Rótulo UI |
|-------|-----------|
| `IN_PERSON_CLINIC` | Consultório/clínica |
| `ONLINE` | Online |
| `HOME_VISIT` | Domiciliar |

Observações (`notes`) adaptam o placeholder na UI conforme a modalidade (endereço, link, sala, etc.).

## Campos no Prisma (`Appointment`)

- `visitKind`, `careSetting` — enums com default consulta única + presencial
- `priceCents` — opcional; **não** vai para o Google
- `notes` — texto sanitizado; **vai** para a descrição do evento Google
- `patientServiceSessionId` — vínculo 1:1 opcional com `PatientServiceSession` pendente; **não** vai para o Google

## Google Calendar — o que sincroniza

| Campo | Push (AI.Evolui → Google) | Import (Google → AI.Evolui) |
|-------|---------------------------|-----------------------------|
| Horário início/fim + TZ | Sim | Sim |
| Título / summary | Sim (`Retorno — Nome`, título custom, etc.) | Sim |
| Tipo (consulta única, retorno, tratamento/plano) | `extendedProperties.private` + linha `Tipo:` na descrição | Sim, se evento criado pelo AI.Evolui ou descrição parseável |
| Modalidade (clínica, online, domiciliar) | `extendedProperties.private` + linha `Local:` | Idem |
| Observações | Linha `Observações:` na descrição (sanitizado) | Sim (parse) |
| Status concluída/cancelada | Nota na descrição; cancelamento **apaga** evento | Parcial |
| `priceCents` | **Não** | **Não** |
| `patientServiceSessionId` / pacote financeiro | **Não** | **Não** |
| Vínculo evolução | **Não** | **Não** |

Implementação: `src/lib/appointment-visit-meta.ts`, `buildEventRequestBody` em `google-calendar-sync.ts`, import em `google-calendar-import.ts`.

Eventos criados só no Google (sem metadados AI.Evolui) importam com defaults: consulta única + consultório/clínica.

## Servidor e UI

- Schemas Zod: `src/lib/appointment-fields-schema.ts`, estendidos em `appointments.ts`
- Resolução de sessão de plano: `src/lib/appointment-plan-session.ts`
- CRUD: `createAppointmentForUser` / `updateAppointmentForUser`
- Intake por voz: `scheduling-intent-schema.ts`, `scheduling-ai-extract.ts`, `scheduling-booking.ts`
- UI: `AgendaAppointmentMetaFields.tsx`, formulário manual e `AgendaEditAppointmentModal.tsx`
- Action: `listPendingTreatmentPlanSessions(patientId, appointmentId?)`

## Testes

```bash
npm run test:appointment-libs   # inclui appointment-visit-meta.test.ts
npm run test:api-v1             # schemas de appointments
```

## Deploy

```bash
npx prisma migrate deploy
```

## Próximas fases

- **Fase 4:** gerador em lote a partir de tratamento/plano
- **Fase 5:** projeção financeira na agenda
