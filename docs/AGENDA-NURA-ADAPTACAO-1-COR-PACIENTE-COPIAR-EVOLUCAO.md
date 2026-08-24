# Adaptação NURA (1) — Cor por paciente na agenda + Copiar última evolução

> **Status:** implementado.

Inspirado na [Plataforma NURA](https://www.youtube.com/watch?v=sU9q_qHXWwA) (tutorial ~32 min), sem regressão do diferencial AI.Evolui (áudio + IA + merge).

---

## 1. Objetivo

1. **Cor por paciente** na agenda semanal — identificar slots pelo olhar (barra lateral colorida).
2. **Copiar última evolução** como base na Nova Evolução — agenda, ficha do paciente ou URL `?copyLast=1`.

---

## 2. Cores: paciente vs confirmação (amarelo/verde)

| Camada | Significado | Quem vê | Plano |
|--------|-------------|---------|-------|
| **Barra lateral 4px** (`inset box-shadow`) | Identidade do **paciente** | Todos | Todos |
| **Fundo amarelo/verde** | **Confirmação** de presença (Fase 3) | Starter+ | `canUseAppointmentConfirmationColors` |
| **Realizada / cancelada** | `status` + badge existentes | Todos | — |

**Regra de produto:** amarelo/verde **não são substituídos** pela cor do paciente — somam-se (NURA usa cinza/verde por estado; nós mantemos confirmação + barra do paciente).

### Cor do paciente

- **`Patient.agendaColor`** — opcional, `#RRGGBB` de paleta fixa (12 cores).
- **`null`** → cor **automática** estável via hash do `patientId` (`resolvePatientAgendaColor`).
- Edição na **ficha do paciente** → seletor «Auto» + swatches.
- **Nunca** obrigatório configurar.

---

## 3. Schema Prisma

```prisma
model Patient {
  agendaColor String? @map("agenda_color") @db.VarChar(7)
}
```

Migração: `20260618180000_patient_agenda_color`.

---

## 4. Copiar última evolução

### Server

- `getLastEvolutionCopyDraft(patientId)` — última `Evolution` por `date desc`; monta draft completo (texto, formulário, exames, artefactos).
- `getPatientNewEvolutionPrefill(patientId)` — nome, idade, diagnóstico (substitui `?patient=nome` frágil).
- Copia `professionalActions`, `patientHandout`, `medicationsAndSupplements`, `clinicalMeta` + campos de formulário (`formQueixa`/`formConduta`/`formDiagnostico`).

### UI

| Entrada | Comportamento |
|---------|---------------|
| `/dashboard/new-evolution?patientId=` | Prefill + painel «Usar como base» |
| `&copyLast=1` | Aplica conteúdo automaticamente |
| Agenda → Evoluir (`?appointmentId=`) | `activePatientId` do bootstrap + mesmo painel |
| Ficha → **Nova Evolução** | `patientId` |
| Ficha → **Continuar da última** | `patientId` + `copyLast=1` |

Ao aplicar: preenche `transcription`, `step=form`, `state=review`. Áudio adicional usa **merge** existente (`existingContent` + `mergeMode`).

Confirmação se já houver texto no editor.

---

## 5. Ficheiros

| Área | Caminho |
|------|---------|
| Paleta + resolve | `src/lib/patient-agenda-color.ts` |
| Rascunho cópia | `src/lib/evolution-copy-draft.ts` |
| Actions | `src/app/actions/patient.ts` |
| Lista agenda | `src/server/services/appointments.ts` |
| Card semanal | `src/components/dashboard/AgendaWeekAppointmentCard.tsx` |
| Painel copiar | `src/components/dashboard/CopyLastEvolutionPanel.tsx` |
| Seletor cor | `src/components/dashboard/PatientAgendaColorPicker.tsx` |
| Nova Evolução | `src/app/dashboard/new-evolution/page.tsx` |
| Ficha | `src/app/dashboard/patients/[id]/page.tsx` |

---

## 6. Critérios de aceite

- [ ] Card na agenda mostra barra lateral com cor estável por paciente.
- [ ] Starter+ mantém fundo amarelo/verde de confirmação independente da cor do paciente.
- [ ] Ficha permite Auto + 12 cores; persiste em `Patient.agendaColor`.
- [ ] Nova Evolução com paciente conhecido exibe painel da última evolução (se existir).
- [ ] «Continuar da última» na ficha pré-carrega o texto.
- [ ] Agenda → Evoluir mostra o mesmo painel.
- [ ] ACL: só pacientes do profissional autenticado.

---

## 7. Fora de escopo (adaptação 3+)

Assinatura por link, documentos administrativos, biblioteca de avaliações fisio — ver roadmap NURA.
