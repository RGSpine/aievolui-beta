# Plano de ação — adequação do Mapa de Saúde (cuidado familiar)

**Objetivo:** aprimorar o que já existe para atender bem gestantes, puérperas e crianças 0–6 **agora**, sem travar o produto nesse nicho. A estrutura deve servir depois a outros ciclos de vida (crônico, idoso, etc.).

**Fora deste plano (por enquanto):** interface WhatsApp e agente de afiliados — entram depois, em cima deste terreno.

**Princípio:** features **genéricas** (ciclo de vida, cronograma de cuidado, membros do perfil, R2 modular) + **conteúdo de referência** plugável (calendário vacinal, marcos, pré-natal) como providers, não como “módulo mãe/bebê” exclusivo.

---

## O que já temos (base a reaproveitar)

| Área | Situação |
|---|---|
| Perfis / dependentes | `HealthProfile` na mesma conta (`relationship`, DOB, panorama) |
| Gravação de consulta + exames | `processHealthIntake` (áudio, OCR, bundle) → `ClinicalSummary` + `HealthTask` |
| Relatos | `HealthJournalEntry` (texto/áudio literal) |
| Check-in | `DailyHealthCheck` (hoje adulto-centrado) |
| Chat assessor + evidência | `runPatientHealthChat` + PubMed/Perplexity sob demanda; contexto = panorama, journal, resumos, tarefas, idade |
| Vínculo com profissional | `ProfessionalPatientLink`, `SharedHealthUpdate`, `ProfessionalMapInvite`, `HealthShareGrant` |
| Chat clínico B2B (Ester) | Já consome updates compartilhados quando o vínculo está ACTIVE |
| Command Bus | Handlers B2C prontos para o mesmo pipeline |

**Lacuna estrutural principal:** um login = um dono. Avô/pai com conta própria **não** co-gestiona o perfil da criança. Não há gestação, vacinas, marcos nem R2 obstétrico/pediátrico no código.

---

## Diretrizes de desenho (não fechar no nicho)

1. **Nomes neutros no schema/UI de sistema:** `careContext`, `CareScheduleItem`, `HealthProfileMember` — não `PregnancyModule` / `BabyOnly`.
2. **UI e copy** podem destacar gestação/0–6 no go-to-market; o modelo de dados permanece extensível.
3. **Calendários de referência** (PNI, marcos, pré-natal MS) entram como **seeds/providers** opcionais.
4. **Chat/evidência:** mesmo pipeline; enriquecer *contexto e queries* quando houver ciclo de vida preenchido.
5. WhatsApp só consome estes mesmos serviços depois.

---

## Frente A — Aprimorar fluxos existentes

### A1. Intake (consulta / exame)

- Injetar no prompt um bloco opcional de contexto do perfil (idade em meses/anos, `careContext` se existir).
- Manter harness estrito (só o que foi dito/legível).
- Tipos de tarefa mais expressivos e genéricos: além de `MEDICATION` / `EXAM` / `RETURN_VISIT`, acrescentar `VACCINE`, `SCREENING`, `CARE_MILESTONE`, `CUSTOM` (enum extensível).
- Arquivos: `src/lib/b2c/health-intake.ts`, `prisma` `HealthTaskType`, grounding.

### A2. Relatos (journal)

- Sem mudança de pipeline (continuar literal).
- Na UI do perfil infantil/gestacional: atalhos de tema (“alimentação”, “sono”, “movimentos”, “amamentação”) como *sugestão de texto*, não campos obrigatórios.
- Arquivos: `HealthJournalPanel`, schemas de journal.

### A3. Comunicação com profissionais

- Garantir que journal / consulta / exame compartilham com clareza o **perfil** (qual dependente) e a idade.
- Melhorar preview no painel do profissional (`PatientSharedUpdatesPanel`) com rótulo do perfil + idade.
- Revisar fluxo de convite para não assumir só `isPrimary` quando o vínculo é com a criança.
- Arquivos: `professional-link.ts`, `care-timeline.ts`, UI vínculos.

### A4. Chat assessor (B2C) + evidência

- Incluir no contexto: `careContext`, itens do cronograma (próximas vacinas/marcos), últimos check-ins adaptados.
- Quando o usuário pedir fontes: bias leve na query de evidência (pediatria / obstetrícia / diretrizes) **sem** inventar clínica; continuar PubMed/Perplexity + citações só sob demanda.
- R0: respostas de “próxima vacina / próximo marco” sem LLM quando houver `CareScheduleItem`.
- Arquivos: `health-chat.ts`, `health-manager.ts`, `evidence-search.ts`.

### A5. Chat clínico do profissional (Ester)

- Já usa linha do cuidado compartilhada; enriquecer `build-patient-context` com idade + careContext do mapa quando o vínculo existir.
- Arquivos: `src/lib/clinical-chat/build-patient-context.ts`.

---

## Frente B — Estrutura familiar (multi-cuidador)

Hoje: vários `HealthProfile` sob **um** `Patient.authUserId`.  
Meta: pai, mãe, avós com **contas próprias** vendo/atualizando o mesmo perfil da criança em tempo quase real (mesmo banco / mesmas actions).

### Modelo proposto (genérico)

**`HealthProfileMember`**

- `healthProfileId`, `patientId` (conta do membro), `role` (`OWNER` | `GUARDIAN` | `CAREGIVER` | `VIEWER`)
- `scopes[]` (`VIEW`, `LOG_JOURNAL`, `CHECKIN`, `INTAKE`, `SHARE_PROFESSIONAL`, `MANAGE_MEMBERS`, …)
- `status` (`INVITED` | `ACTIVE` | `REVOKED`), convite com token (espelhar `ProfessionalMapInvite`)
- Autoria: `createdByPatientId` / `channel` em journal, check-in, intake, tasks

**Regras**

- Perfil `relationship=self` (ex.: gestante) **privado por padrão** — ser cuidador da criança não abre a ficha da mãe.
- Consentimento do responsável (LGPD art. 14) antes de compartilhar dados de menor com profissional ou segundo cuidador.
- Autorização: trocar “perfil só do dono” por `requireProfileScope(profileId, scope)`.

**UI**

- Em Perfil / Família: convidar por e-mail ou link; listar membros; revogar.
- Switcher de perfil mostra perfis próprios **e** perfis onde a pessoa é membro ACTIVE.

---

### Fase 3 — implementado (código)

| Peça | Arquivo |
|---|---|
| Modelo `HealthProfileMember` + enums de papel/status | `prisma/schema.prisma`, `prisma/migrations/20261115233000_health_profile_members` |
| Contrato de escopos (`VIEW`, `LOG_JOURNAL`, `CHECKIN`, `INTAKE`, `SHARE_PROFESSIONAL`, `MANAGE_MEMBERS`) | `src/lib/b2c/profile-access/schemas.ts` |
| Token de convite (SHA-256, comparação em tempo constante) | `src/lib/b2c/profile-access/token.ts` |
| `listAccessibleProfiles`, `resolveProfileAccess`, `requireProfileScope` | `src/lib/b2c/profile-access/access.ts` |
| Criar/aceitar/atualizar/revogar convite | `src/lib/b2c/profile-access/invites.ts` |
| Server Actions | `src/app/actions/family.ts` |
| UI Família (convidar, papéis, escopos, revogar) | `src/components/b2c/HealthProfileFamilyPanel.tsx`, rota `/mapa-saude/familia` |
| Página de aceite por link | `/mapa-saude/familia/convite/[token]` + `AcceptFamilyInviteCard` |
| Switcher e `requireB2cPatientContext` | `src/lib/b2c/patient-session.ts` (perfis próprios + memberships ACTIVE; `scope` opcional) |
| Escopos aplicados | `b2c-health.ts`: check-in/tarefas → `CHECKIN`, relatos → `LOG_JOURNAL`, captar/revisão → `INTAKE`, compartilhar → `SHARE_PROFESSIONAL`; também: chat → `INTAKE` (persiste panorama), wearable → `CHECKIN`, cronograma (status) → `CHECKIN`, editar perfil do dependente → `INTAKE`. `scope` é validado sobre o perfil efetivo (inclusive o ativo via cookie/header) |
| Testes | `src/lib/b2c/profile-access/profile-access.test.ts` (7 casos) |

**Regras de segurança:** token nunca é armazenado em claro; o convite só é aceito pela conta com o e-mail informado; perfil `self` de outra pessoa nunca entra na lista sem convite; revogar limpa o token e derruba o acesso imediatamente; convites limitados a 10/hora por conta.

---

## Frente C — Cronograma de cuidado (vacinas, marcos, pré-natal)

Modelo genérico **`CareScheduleItem`** (ligado a `healthProfileId`):

| Campo | Uso |
|---|---|
| `kind` | `vaccine` \| `milestone` \| `appointment` \| `custom` |
| `title`, `description?` | Texto |
| `dueAt` / `windowStart` / `windowEnd` | Janela |
| `completedAt`, `status` | pending / done / skipped |
| `source` | `manual` \| `intake` \| `reference_calendar` |
| `referenceCode?` | Ex.: código PNI / marco (opcional) |
| `metadata` Json | Extensível (dose, lateralidade, etc.) |

**Providers de referência (plugáveis, feature flag):**

1. Calendário vacinal infantil (PNI 0–6) — seed inicial do nicho atual  
2. Marcos de desenvolvimento (faixas etárias)  
3. Linha pré-natal / puerpério (consultas e exames típicos) — sem diagnosticar  

Mesma tabela serve depois a outros calendários (idoso, crônico).

**UI:** seção no Mapa (“Cronograma” / dentro de Hoje) — próximos itens, marcar feito, gerar a partir do provider ao criar/editar perfil com DOB + careContext.

### Fase 2 — implementado (código)

| Peça | Arquivo |
|---|---|
| Modelo + enums `CareScheduleKind` / `CareScheduleStatus` | `prisma/schema.prisma`, `prisma/migrations/20261115220000_care_schedule_items` |
| Tipos / contrato de provider | `src/lib/b2c/care-schedule/types.ts` |
| Providers PNI 0–6, marcos, pré-natal | `src/lib/b2c/care-schedule/providers/*` |
| Planejamento por âncora (DOB / DUM) + limite de 8 anos | `src/lib/b2c/care-schedule/sync.ts` |
| CRUD, sync idempotente, bloco de prompt | `src/lib/b2c/care-schedule/service.ts` |
| Server Actions | `src/app/actions/care-schedule.ts` |
| UI (filtros, marcar feito, ignorar, atualizar) | `src/components/b2c/CareSchedulePanel.tsx` |
| Nova seção do mapa | `src/lib/b2c/patient-map-sections.ts` (`cronograma`), `HealthMapClient` |
| Contexto no assessor | `health-chat.ts` (bloco CRONOGRAMA) + `r0-operational-reply.ts` (R0 sem LLM) |
| Testes | `src/lib/b2c/care-schedule/sync.test.ts` (6 casos) |

**Garantias:** sync idempotente por `(healthProfileId, referenceCode)`; itens concluídos/ignorados nunca são recriados; nenhum item futuro além de ~8 anos; conteúdo é referência educativa — a caderneta/profissional prevalece (dito na UI e no prompt).

---

## Frente D — Contexto de ciclo de vida no perfil

Em `HealthProfile` (coluna Json `careContext` ou campos opcionais):

```ts
careContext?: {
  lifeStage?: "pregnancy" | "postpartum" | "infant" | "child" | "adult" | "other";
  // pregnancy (opcional)
  dum?: string; // ISO date
  dpp?: string;
  gestationalWeeks?: number; // derivado ou informado
  // postpartum
  deliveryDate?: string;
  // infant/child — idade vem sobretudo de dateOfBirth
}
```

- Inferência suave: se `relationship=child` e idade &lt; 6 anos → sugerir `lifeStage=infant|child`; se self + DUM → pregnancy.
- Check-in: templates por `lifeStage` (adulto atual permanece; gestante/bebê com métricas adequadas via Json/`CareCheckInTemplate`).

---

## Frente E — Segurança e urgência (R2 modular)

Ampliar `orchestrator-risk.ts` com **pacotes** de padrões (ativados por texto e, se disponível, por `lifeStage`):

- Obstétrico: sangramento gestacional, redução de movimentos, cefaleia intensa + visão, etc.  
- Pediátrico/lactente: cianose, dificuldade para mamar + letargia, convulsão, desidratação grave  

Resposta continua **fixa**, sem LLM, sem vitrine/comércio. Testes em `orchestrator-risk.test.ts`.

---

## Ordem de execução sugerida

| Fase | Entrega | Depende de | Status |
|---|---|---|---|
| **1. Fundação clínica** | `careContext` no perfil + R2 modular + tipos de tarefa estendidos + contexto no chat/intake | — | **Feito (código)** |
| **2. Cronograma** | `CareScheduleItem` + UI + provider vacinas/marcos/pré-natal (seeds) | Fase 1 | **Feito (código)** |
| **3. Família multi-conta** | `HealthProfileMember` + convites + `requireProfileScope` + autoria | Fase 1 | **Feito (código)** |
| **4. Polimento de fluxos** | Check-in por lifeStage; paridade mobile perfis; preview pro com idade/perfil; consentimento menor | 1–3 | Próxima |
| **5. Depois** | WhatsApp (traduz os mesmos comandos); afiliados | 1–4 estáveis | Depois |

---

## Critérios de sucesso

- Gestante / cuidador de criança 0–6 consegue: gravar consulta, anexar exame, relatar, ver cronograma (vacina/marco), conversar com o assessor com contexto adequado e compartilhar com o profissional.
- Pai/avó com login próprio participa do perfil da criança (após convite), sem ver a ficha privada da mãe.
- Nenhuma feature do schema impede uso por adulto crônico ou outro público depois.
- R2 obstétrico/pediátrico dispara texto fixo nos testes.
- WhatsApp continua **não** bloqueante para este plano.

---

## Fase 4 — Polimento de fluxos (implementado)

### 4.1 Check-in por ciclo de vida
- `DailyHealthCheck.lifeStageCheck` (Json) — envelope `{ stage, data }` validado por estágio.
- `src/lib/b2c/life-stage-check.ts`:
  - Schemas: `pregnancyCheckSchema`, `postpartumCheckSchema`, `infantCheckSchema` (reaproveitado para `child`).
  - `lifeStageCheckTemplate(stage)` → campos, rótulos e hints para a UI.
  - `validateLifeStageCheckData(stage, raw)` descarta chaves de outro estágio (sem quebrar o save).
  - `formatLifeStageCheckLine(stage, data)` gera a linha humana injetada no prompt do assessor.
- Gestação: movimentos fetais, PA em casa, inchaço, humor, contrações.
- Puerpério: mamadas, dificuldade para amamentar, lóquios, sono, humor.
- Bebê/criança: mamadas ou refeições, fraldas molhadas, evacuações, sono, irritação/temperatura.
- `DailyHealthCheckPanel` renderiza o bloco do estágio antes dos campos adultos; `HealthMapSnapshot.careLifeStage` resolve o estágio (careContext → sugestão por idade).
- `formatDailyHealthContextBlock` anexa a linha por estágio ao bloco do prompt.

### 4.2 Preview do profissional com perfil e idade
- `listIncomingShareNotifications` e a caixa do dashboard selecionam `relationship`, `dateOfBirth` e `careContext` do `HealthProfile`.
- `profileContextHint()` em `src/lib/dashboard-notifications.ts` acrescenta `(filho(a), 14 meses)`, `(gestante, 28 semanas)`, `(pós-parto, 3 meses)` ao título da notificação — o profissional sabe de quem é o registro sem abrir a ficha.

### 4.3 Paridade mobile
- API v1: `POST /api/v1/patient/care-schedule`, `GET/POST/DELETE /api/v1/patient/family`; `/patient/home` agora devolve `role`, `isOwner`, `ownerName` e `pendingFamilyInvites`.
- App Expo: nova seção **Cronograma** (`cronograma`) com marcar/desmarcar item, chip "· família" nos perfis co-gerenciados e alerta de convite pendente.
- `savePatientCheck` aceita `lifeStageCheck`.

### 4.4 Consentimento de menor (LGPD art. 14)
- `src/lib/b2c/minor-consent.ts`:
  - `isMinor`, `requiresGuardianConsent`, `requiresStrictGuardianConsent` (< 12 anos).
  - `checkSharingConsent()` — bloqueia: (a) não-responsável; (b) responsável sem marcar o consentimento nesta ação.
  - `MINOR_CONSENT_COPY` — texto exibido no checkbox.
- Enforçado em servidor: `setHealthShare` (`guardianConsent`) e `shareHealthItem` (`guardianConsent`).
- UI: `ShareHealthUpdateButton` mostra o aviso e desabilita o envio até o responsável confirmar; `HealthMapSnapshot.isMinorProfile` alimenta o fluxo.

### Testes
- `npx tsx --test src/lib/b2c/phase4.test.ts` — 11 testes (consentimento + templates + prompt).
- `npx tsx --test src/lib/b2c/care-schedule/sync.test.ts` — 6 testes.
- `npx tsx --test src/lib/b2c/profile-access/profile-access.test.ts` — 7 testes.

---

## Arquivos-âncora

- Schema: `prisma/schema.prisma` (`HealthProfile`, `HealthTask`, …)
- Intake / chat: `src/lib/b2c/health-intake.ts`, `health-chat.ts`, `orchestrator-risk.ts`
- Vínculos: `src/lib/b2c/professional-link.ts`, `care-timeline.ts`
- UI: `src/components/b2c/*`, `mapa-saude/*`
- Ester: `src/lib/clinical-chat/build-patient-context.ts`
- Ciclo de vida / consentimento: `src/lib/b2c/life-stage-check.ts`, `src/lib/b2c/minor-consent.ts`
- Mobile: `apps/mobile/lib/patient-api.ts`, `apps/mobile/app/(patient)/section/[slug].tsx`
- Roadmap B2C atual: `docs/B2C-MAPA-SAUDE-ROADMAP.md` (atualizar quando a Fase 1 começar)
