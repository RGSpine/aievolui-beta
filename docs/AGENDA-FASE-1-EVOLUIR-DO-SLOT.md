# Agenda — Fase 1: Evoluir a partir do slot

> **Status:** implementado (schema + servidor + UI agenda / Nova Evolução / ficha).

Especificação de **schema Prisma**, **regras de servidor** e **fluxo de telas** para vincular uma marcação (`Appointment`) à **Nova Evolução**, no espírito da NURA (“clicar no horário → evoluir com data/hora já preenchidas”), preservando o diferencial AI.Evolui (áudio + IA).

> **Escopo desta fase:** apenas o elo clínico agenda → evolução + UX mínima.  
> **Fora de escopo:** tipos de sessão, pacotes em lote, cores por paciente, projeção financeira (Fases 2–5).

---

## 1. Objetivo e critérios de pronto

### Objetivo

Permitir que o profissional, na **Agenda semanal**, abra a **Nova Evolução** a partir de uma marcação e salve o prontuário **ligado a esse horário**, sem redigitar paciente nem data.

### Critérios de aceite (DoD)

1. Na agenda, marcações elegíveis exibem **“Nova evolução”**.
2. A URL `/dashboard/new-evolution?appointmentId=<id>` carrega contexto da marcação (paciente, horário, banner).
3. Ao **salvar** a evolução, o registro fica com `Evolution.appointmentId` preenchido.
4. A marcação passa para `COMPLETED` (se ainda `SCHEDULED`).
5. Reconciliação de pacote (`SessionConsumptionEvent`) usa **appointmentId + evolutionId** quando aplicável, sem consumo duplicado no mesmo dia.
6. Marcação que **já tem evolução** não permite segunda evolução no mesmo slot (UI + servidor).
7. Rotas autenticadas; `appointmentId` validado com Zod; sem vazar dados de outro profissional.

---

## 2. Estado atual (baseline)

| Peça | Hoje |
|------|------|
| `Appointment` | `startAt`, `endAt`, `patientId`, `status`, `title`, `source` |
| `Evolution` | Sem FK para agenda |
| `SessionConsumptionEvent` | `appointmentId?` e `evolutionId?` (únicos), usados só no financeiro |
| Agenda UI | “Marcar realizada”; sem CTA de evolução |
| Nova Evolução | Query `?patient=&age=&diagnosis=` (nome na URL, frágil) |
| `saveEvolution` | `linkedPatientId`; sem `appointmentId` |
| Consumo | `onAppointmentMarkedCompleted` **ou** `onEvolutionRecorded` (máx. 1 auto/dia/paciente) |

**Lacuna:** o vínculo clínico slot ↔ evolução não existe; o financeiro já prevê IDs, mas a evolução não grava `appointmentId`.

---

## 3. Schema Prisma (Fase 1)

### 3.1 Alteração em `Evolution`

Relação **1:1 opcional** — no máximo **uma evolução por marcação** (comportamento NURA).

```prisma
model Evolution {
  id                       String                    @id @default(uuid())
  patientId                String
  /**
   * Marcação de origem (Fase 1 — evoluir do slot). Opcional: evoluções avulsas continuam sem vínculo.
   */
  appointmentId            String?                   @unique @map("appointment_id")
  content                  String?                   @db.Text
  // ... campos existentes inalterados ...

  patient                  Patient                   @relation(fields: [patientId], references: [id], onDelete: Cascade)
  appointment              Appointment?              @relation(fields: [appointmentId], references: [id], onDelete: SetNull)
  sessionConsumptionEvents SessionConsumptionEvent[]

  @@index([appointmentId])
  // índices existentes mantidos
}
```

```prisma
model Appointment {
  // ... campos existentes ...

  evolution                Evolution?
  sessionConsumptionEvents SessionConsumptionEvent[]
}
```

### 3.2 Decisões de modelagem

| Decisão | Escolha | Motivo |
|---------|---------|--------|
| Cardinalidade | 1 evolução : 0–1 appointment | Evitar duas evoluções no mesmo slot; errata = editar evolução existente |
| `onDelete: SetNull` em `Evolution.appointmentId` | Se marcação for apagada no futuro, evolução permanece | LGPD / histórico clínico |
| `@unique` em `appointmentId` | Sim | Garantia no banco |
| Novos campos em `Appointment` | **Nenhum** na Fase 1 | `status` + relação `evolution` bastam |
| Novo enum / `sessionKind` | **Fase 2** | Fora do escopo |

### 3.3 Migração

Nome sugerido: `YYYYMMDDHHMMSS_evolution_appointment_link`

SQL conceitual:

```sql
ALTER TABLE "Evolution" ADD COLUMN "appointment_id" TEXT;
CREATE UNIQUE INDEX "Evolution_appointment_id_key" ON "Evolution"("appointment_id");
CREATE INDEX "Evolution_appointment_id_idx" ON "Evolution"("appointment_id");
ALTER TABLE "Evolution" ADD CONSTRAINT "Evolution_appointment_id_fkey"
  FOREIGN KEY ("appointment_id") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```

Comandos:

```bash
npx prisma migrate dev --name evolution_appointment_link
npx prisma generate
```

### 3.4 Dados legados

- Evoluções antigas: `appointmentId = null` (OK).
- Marcações `COMPLETED` sem evolução: continuam elegíveis para “Nova evolução” até existir `Evolution` ligada.

---

## 4. Regras de servidor

### 4.1 Novo serviço: contexto da marcação

**Arquivo alvo:** `src/server/services/appointment-evolution-link.ts` (ou métodos em `appointments.ts`).

**`getAppointmentEvolutionBootstrap(userId, appointmentId)`**

Retorno (sucesso):

```ts
type AppointmentEvolutionBootstrap = {
  appointmentId: string;
  patientId: string;
  patientName: string;
  patientAge: string | null;
  patientDiagnosis: string | null;
  startAt: string;       // ISO UTC
  endAt: string;
  timezoneAtBooking: string;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  title: string | null;
  /** Label pt-BR para o banner, ex.: "Terça, 15/06 · 14:00–15:00" */
  slotLabel: string;
  existingEvolutionId: string | null;
  canStartEvolution: boolean;
  blockReason?: string;  // ex.: "Esta marcação já possui evolução registrada."
};
```

**Validações (ordem):**

1. `appointmentId` — Zod `z.string().min(1)`.
2. `Appointment` existe e `professionalUserId === userId`.
3. `status !== CANCELLED`.
4. `Patient` pertence ao mesmo `userId`.
5. Se já existe `Evolution` com este `appointmentId` → `canStartEvolution: false`, `existingEvolutionId` preenchido.
6. Caso contrário → `canStartEvolution: true`.

**Não expor** em logs: diagnóstico completo, conteúdo clínico.

### 4.2 Estender `saveEvolution`

**`SaveEvolutionInput`** — adicionar:

```ts
appointmentId?: string;
```

**Fluxo quando `appointmentId` presente** (dentro de transação Prisma):

```
1. Carregar Appointment (ACL + status + patientId)
2. Rejeitar se CANCELLED ou se já existe Evolution com este appointmentId
3. Rejeitar se patientId da evolução ≠ appointment.patientId
   (linkedPatientId / paciente resolvido deve bater)
4. prisma.evolution.create({ ..., appointmentId })
5. Se appointment.status === SCHEDULED → update status COMPLETED
6. onEvolutionRecorded({ ..., evolutionId, appointmentId })  // ver 4.3
```

**Mensagens de erro (400):**

- `Marcação não encontrada ou sem permissão.`
- `Esta marcação foi cancelada.`
- `Já existe evolução vinculada a esta marcação.`
- `O paciente da evolução não corresponde à marcação.`

### 4.3 Reconciliação financeira

Atualizar `onEvolutionRecorded` para aceitar `appointmentId?: string | null` e repassar a `tryConsumePendingSessionForPatient`.

Comportamento desejado ao salvar evolução **do slot**:

1. Um único `SessionConsumptionEvent` quando houver pacote pendente.
2. Chaves únicas `appointmentId` / `evolutionId` impedem duplicata.
3. Regra “máx. 1 consumo auto por paciente/dia” **mantida** — se o profissional já marcou “Realizada” antes, `onAppointmentMarkedCompleted` pode ter consumido; `onEvolutionRecorded` recebe `reason` silencioso (já hoje é fire-and-forget).

**Não** chamar `onAppointmentMarkedCompleted` **e** `onEvolutionRecorded` em sequência no mesmo save — apenas `onEvolutionRecorded` com **ambos** os IDs.

### 4.4 Listagem da agenda

Estender `listAppointmentsInRangeForUser` / `AppointmentListItem`:

```ts
type AppointmentListItem = {
  // ... existente ...
  evolutionId: string | null;
  hasEvolution: boolean;
};
```

Query: `include: { evolution: { select: { id: true } } } }`.

### 4.5 Server Action pública

**`src/app/actions/appointment.ts`**

```ts
export async function getAppointmentEvolutionBootstrap(
  appointmentId: string,
): Promise<AppointmentActionResult<AppointmentEvolutionBootstrap>>;
```

`revalidatePath` após save: `/dashboard/agenda`, `/dashboard/patients`, `/dashboard/patients/[id]`.

---

## 5. Fluxo de telas

### 5.1 Mapa de navegação

```mermaid
flowchart TD
  A["/dashboard/agenda"] -->|Nova evolução| B["/dashboard/new-evolution?appointmentId=…"]
  B -->|bootstrap OK| C[Banner + formulário / gravação]
  B -->|já evoluída| D[Toast + link evolução / ficha]
  B -->|cancelada / 403| E[Toast + voltar agenda]
  C -->|Salvar| F[saveEvolution + vínculo]
  F --> G[Toast sucesso]
  G --> H[Voltar agenda]
  G --> I[Ficha do paciente]
```

### 5.2 Tela: Agenda semanal (`/dashboard/agenda`)

**Arquivo:** `src/app/dashboard/agenda/page.tsx`

Por item na grade (por dia):

| Estado | UI |
|--------|-----|
| `SCHEDULED`, sem evolução | Botão primário **“Nova evolução”** (ícone `Mic`) |
| `COMPLETED`, sem evolução | Mesmo botão (NURA evolui após “dar baixa”) |
| Com `hasEvolution` | Badge **“Evoluída”** + link **“Ver na ficha”** → `/dashboard/patients/[patientId]` (scroll evoluções) |
| `CANCELLED` | Não listada (já filtrada) |

**Ação do botão:**

```ts
router.push(`/dashboard/new-evolution?appointmentId=${encodeURIComponent(item.id)}`);
```

Manter **“Marcar realizada”** — fluxos independentes: marcar realizada consome pacote; evoluir depois ainda vincula clínico.

**Opcional (nice):** segundo botão outline “Só marcar realizada” vs primário “Nova evolução” — produto pode priorizar evolução como CTA principal.

### 5.3 Tela: Nova Evolução (`/dashboard/new-evolution`)

**Arquivo:** `src/app/dashboard/new-evolution/page.tsx`

#### Query params (prioridade)

| Param | Uso Fase 1 |
|-------|------------|
| `appointmentId` | **Principal** — bootstrap servidor |
| `patient`, `age`, `diagnosis` | Legado (ficha); ignorar se `appointmentId` válido |

#### Novo efeito no mount

```ts
const appointmentId = searchParams.get("appointmentId");
useEffect(() => {
  if (!appointmentId) return;
  void getAppointmentEvolutionBootstrap(appointmentId).then((res) => {
    if (!res.success) { toast.error(...); router.replace("/dashboard/agenda"); return; }
    if (!res.data.canStartEvolution) {
      toast.message(res.data.blockReason);
      if (res.data.existingEvolutionId) { /* link ficha */ }
      return;
    }
    appointmentContextRef.current = res.data;
    linkedPatientIdRef.current = res.data.patientId;
    setStep("form");
    setPatientData({ nome, idade, diagnostico, dataAtendimento: from startAt local });
  });
}, [appointmentId]);
```

#### Componente: `AppointmentEvolutionContextBanner`

**Arquivo sugerido:** `src/components/dashboard/AppointmentEvolutionContextBanner.tsx`

```
┌─────────────────────────────────────────────────────────────┐
│ 📅 Marcação: Terça, 15/06 · 14:00–15:00 · Maria Silva      │
│ Evolução será vinculada a este horário.                     │
│                                    [ Voltar à agenda ]      │
└─────────────────────────────────────────────────────────────┘
```

- Estilo: `Card` ou `Alert` com borda azul (consistente com Nova Evolução).
- `dataAtendimento` derivada de `startAt` no fuso `timezoneAtBooking` (Luxon, mesmo padrão da agenda).

#### Persistência

No payload de `saveEvolution` (review/final):

```ts
appointmentId: appointmentContextRef.current?.appointmentId ?? undefined,
```

**Não permitir** trocar paciente na UI quando `appointmentId` ativo (campos nome bloqueados ou hidden) — evita mismatch servidor.

#### Pós-save

Toast: `Evolução salva e vinculada à marcação das 14:00.`

Botões:

- **Voltar à agenda**
- **Ver ficha do paciente**

`revalidate` já coberto nas actions.

### 5.4 Tela: Ficha do paciente (ajuste mínimo)

**Arquivo:** `src/app/dashboard/patients/[id]/page.tsx`

Na lista de evoluções, se `evolution.appointmentId`:

- Subtexto: `Vinculada à agenda · 15/06 14:00` (buscar `Appointment` ou denormalizar label no save — **Fase 1:** join leve ou omitir label se custo alto; mínimo = ícone calendário).

**Opcional Fase 1:** apenas ícone `CalendarDays` com `title` tooltip.

### 5.5 Estados de erro (UX)

| Situação | Comportamento |
|----------|----------------|
| `appointmentId` inválido | Toast + redirect agenda |
| Marcação de outro profissional | 403 genérico |
| Já evoluída | Toast + link ficha |
| Cancelada | Toast + agenda |
| Plano sem evoluções | Modal limite existente (inalterado) |

---

## 6. Contratos e arquivos a tocar (checklist implementação)

### Prisma / DB

- [ ] `prisma/schema.prisma` — `Evolution.appointmentId` + relação
- [ ] Migração `evolution_appointment_link`

### Servidor

- [ ] `src/server/services/appointment-evolution-link.ts` (bootstrap + assert)
- [ ] `src/server/services/appointments.ts` — `evolutionId` na listagem
- [ ] `src/app/actions/appointment.ts` — `getAppointmentEvolutionBootstrap`
- [ ] `src/app/actions/patient.ts` — `SaveEvolutionInput.appointmentId` + transação
- [ ] `src/lib/finance/reconcile-session.ts` — `onEvolutionRecorded` com `appointmentId`

### UI

- [ ] `src/app/dashboard/agenda/page.tsx` — CTA + badge
- [ ] `src/components/dashboard/AppointmentEvolutionContextBanner.tsx`
- [ ] `src/app/dashboard/new-evolution/page.tsx` — bootstrap + save
- [ ] `src/app/dashboard/patients/[id]/page.tsx` — indicador opcional

### Testes

- [ ] Unit: bootstrap ACL, cancelada, já evoluída
- [ ] Unit: `saveEvolution` rejeita patient mismatch
- [ ] Unit: transação marca `COMPLETED` + `appointmentId` na evolução
- [ ] Integração: consumo único com ambos IDs

### Skill / docs

- [ ] Atualizar `.cursor/skills/agenda-profissional-brasil-google/SKILL.md` — nota “Fase 1 implementada” quando mergear
- [ ] Este documento permanece como referência de produto

---

## 7. Casos de borda

| Caso | Comportamento |
|------|----------------|
| Profissional marca **Realizada** e depois **Nova evolução** | Permitido; evolução vincula; consumo já feito no “Realizada” — OK |
| **Nova evolução** antes de **Realizada** | Save vincula + passa para `COMPLETED` + consumo via `onEvolutionRecorded` |
| Duas evoluções no mesmo dia, slots diferentes | Consumo auto: só 1/dia/paciente — segunda com `reason` ignorado (comportamento atual) |
| Evolução avulsa (sem `appointmentId`) | Inalterado |
| `linkedPatientId` ausente mas nome igual | Resolver paciente como hoje; se `appointmentId`, **exigir** `linkedPatientId === appointment.patientId` |
| Marcação importada Google (`GOOGLE_SYNC`) | Mesmas regras |
| Timezone | `dataAtendimento` = dia civil de `startAt` em `timezoneAtBooking` |

---

## 8. Segurança (LGPD)

- Bootstrap e save: **sempre** filtrar por `professionalUserId` / `userId` do paciente.
- `appointmentId` na URL: IDs opacos (`cuid`); sem enumeração em API pública.
- Rate limit da evolução (`AI_GENERATION_RATE_LIMIT`) — inalterado.
- Logs: só `appointmentId` + `evolutionId`, sem conteúdo clínico.

---

## 9. Relação com Fases 2–5 (preview)

| Fase | Depende da Fase 1? |
|------|---------------------|
| 2 — Tipos de sessão / valor no `Appointment` | Não bloqueia; `appointmentId` na evolução continua válido |
| 3 — Cores na grade | Pode usar `hasEvolution` já retornado na listagem |
| 4 — Pacote / frequência em lote | Gera N `Appointment`; cada um pode usar o mesmo fluxo “Nova evolução” |
| 5 — Projeção financeira | Usa `Appointment` + status + evolução |

---

## 10. Resumo executivo

**Uma coluna** (`Evolution.appointmentId`), **um bootstrap** server-side, **um banner** na Nova Evolução e **um botão** na agenda fecham o gap mais citado vs NURA, sem sacrificar o fluxo por áudio/IA. O financeiro já estava preparado (`SessionConsumptionEvent`); a Fase 1 torna o vínculo **clínico e visível** no produto.

**Próximo passo de engenharia:** implementar checklist §6 na ordem Prisma → serviços → agenda UI → new-evolution UI → testes.
