---
name: plan-access-gates
description: >-
  Matriz de acessos e bloqueios por plano (Básico, Profissional, Premium,
  Consultório, Clínica): limites numéricos, feature flags, sessões simultâneas,
  gates de UI/API/Server Actions. Usar ao editar plan-limits.ts, billing.ts,
  office-finance-access.ts, dashboard nav, páginas Premium ou fluxo PENDING/checkout.
  Gatilhos: canUseOfficeFinance, canUsePatientClinicalChat, isProfissionalOrAbove,
  getMaxConcurrentSessionsForPlan, bloqueio plano, upgrade, feature gate.
---

# Planos — acessos, bloqueios e sessões

## Tiers comerciais

| Plano | Código Prisma | Tier efetivo (`effectivePlanForFeatures`) | Sessões simultâneas / Intra Users |
|-------|---------------|-------------------------------------------|-----------------------------------|
| Básico | `BASICO` | `BASICO` | 1 (Stripe ou influencer — último login vence) |
| Profissional | `PROFISSIONAL` | `PROFISSIONAL` | 1 (Stripe ou influencer — último login vence) |
| Premium | `PREMIUM` | `PREMIUM` | 1 (Stripe ou influencer — último login vence) |
| Consultório | `CONSULTORIO` | `PREMIUM` (features) | **5** |
| Clínica | `CLINICA` | `PREMIUM` (features) | **10** |
| Pré-pagamento | `PENDING` / `NONE` | limites zero + flags negadas | ∞ (não expulsar checkout) |

**Influencer com Stripe já ativo:** ao marcar parceria no admin, a cobrança é pausada (`pause_collection: void`) — o período já pago não é reembolsado e as próximas faturas não são cobradas. O acesso permanece Premium. O webhook `customer.subscription.updated` repete a pausa se a assinatura ainda estiver coletando. Ao remover a parceria, a cobrança é retomada se a assinatura ainda existir. Não apagar `stripeCustomerId` / `stripeSubscriptionId` nesse fluxo.

**Regra:** Premium, Consultório e Clínica têm **todas** as features Premium. Consultório/Clínica diferem no teto de dispositivos (`getMaxConcurrentSessionsForPlan` em `access-session.ts`) e no teto de Intra Users (`maxIntraUsersForPlan` em `intra-user/constants.ts`) — ambos **5 / 10**. Gestão da equipe continua só com perfil **ADMIN** (PIN). **Repasse/comissão:** só CONSULTORIO/CLINICA — ver skill `consultorio-financeiro` (Balanço dos colaboradores).

### Sessões simultâneas (`access-session.ts`)

Telas = dispositivos com **heartbeat recente** (~10 min), não registros antigos no banco.

| Plano | Telas | Tentativa acima do teto |
|-------|-------|-------------------------|
| Individuais (Básico / Profissional / Premium) | 1 | **Último login vence** — o outro aparelho é desconectado (PWA, notebook, app). Vale Stripe **e** influencer. |
| Consultório | 5 | **Bloqueia** — aviso “conta já em uso no máximo de aparelhos” |
| Clínica | 10 | **Bloqueia** |

- Contagem em tempo real (`ACCESS_SESSION_CONCURRENT_MS`).
- **Influencer não fura o teto de aparelhos.** Features Premium sim; 2º dispositivo no plano individual = o primeiro cai.
- Heartbeat (`PATCH`) **não** reassume o slot depois de ser desconectado.
- Claim (`POST claim:true`) no login e no boot do dashboard assume o único slot individual e grava o IP (`x-forwarded-for`).
- Dono da plataforma (`isPlatformOwnerEmail`): sem teto.
- Gerenciar/encerrar: Meu Perfil → Dispositivos ativos.
- Ficheiro: `src/lib/access-session.ts`, API `/api/access-session`, UI `AccessSessionsPanel`.
- Intra Users: `maxIntraUsersForPlan` + paleta `INTRA_USER_COLOR_PALETTE` (≥10 cores para Clínica); gestão só **ADMIN**.

### Impacto operacional / storage do aumento 3→5 e 6→10

| Recurso | Efeito | Risco storage |
|---------|--------|---------------|
| `UserAccessSession` | +2 / +4 slots ativos no pico por tenant | **Negligível** — linhas pequenas; TTL 30d + janela concorrente 10 min; índice `(userId, lastSeenAt)` |
| `IntraUser` | +2 / +4 perfis máximos por tenant | **Negligível** — nome/cor/PIN hash |
| Dados clínicos | Mais profissionais → mais pacientes/evoluções/agenda | **Crescimento de produto** (esperado), não overhead estrutural do limite |
| Cores na agenda | `IntraUser.color` + `Patient.agendaColor` (VARCHAR 7) | Sem tabelas novas; paleta expandida só no app |

**Não** exige migração Prisma de schema (limites são constantes de app). Comentários no `schema.prisma` documentam os tetos.

### Intra Users — onboarding da equipe

1. Conta Consultório/Clínica **nova** (só titular): entra direto (sem «Quem está atendendo?») para cadastrar a equipe em Meu Perfil.
2. Com **2+** Intra Users e sem cookie de perfil: tela «Quem está atendendo?» (ADMIN com PIN).
3. Ao criar o 2º profissional, o cookie é limpo → próxima navegação exige seleção.

## Limites numéricos (`getPlanLimits`)

| | Básico | Profissional | Premium+ |
|---|--------|--------------|----------|
| Evoluções/mês | 20 | 80 | ∞ |
| Pacientes | 10 | 100 | ∞ |
| Áudio/gravação | 2 min | 3 min | 6 min |
| Imagens na evolução | não | não | sim |
| Docs IA/mês (aba Exames) | 5 | ilimitado | ilimitado |
| Importações de histórico/mês (outra plataforma) | 5 | 20 | ∞ |

`PENDING` → `PENDING_CHECKOUT_LIMITS` (zero; ver `basico-plan.ts`).

Importações de histórico (Nova Evolução → toggle abaixo dos documentos) **não** consomem a cota de evoluções novas; usam `historyImportCount` / `canImportPatientHistory` / `getMaxHistoryImportsPerMonth`.

## Matriz de features (`src/lib/plan-limits.ts`)

### Profissional ou superior (`isProfissionalOrAbove`)

- Perfil clínico avançado, metas, homônimos, Evolução Visual
- Agenda: intake só por áudio (sem foto), cores amarelo/verde, **projeção financeira na semana** (≠ Consultório financeiro)
- Visão em merge de documentos
- Anexos imagem/PDF no extrator financeiro **só após ter Premium** (módulo bloqueado abaixo)

### Premium ou superior (`isPremiumFeatureTier` → flags abaixo)

| Flag | Rota / área |
|------|-------------|
| `canUseOfficeFinance` | `/dashboard/finances`, `clinic-finances.ts`, fiscal-*, `/api/finance-agent`, `/api/office-finance/*` |
| `canUseServiceSpaces` | Espaços de Serviços (salas/unidades) — **só** Consultório e Clínica; ver `docs/SERVICE-SPACES.md` |
| `canUseFinanceAssistant` | Agente IA dentro do financeiro (alias de `canUseOfficeFinance`) |
| `canUsePatientClinicalChat` | `/dashboard/clinical-chat`, Ester |
| `canUsePatientExamFolder` | Upload manual pasta de exames |
| `canUseAgendaReports` | Relatórios voz/texto da agenda |
| `canUsePrioritySupport` | WhatsApp prioritário |
| `canUseYieldManagement` | `/dashboard/gestao-inteligente`, yield job, marketplace B2C |

## Onde aplicar gates (checklist)

1. **Server Actions** — checar plano antes de Prisma (`requireOfficeFinanceUser`, flags em `plan-limits.ts`).
2. **API routes** — 403 com mensagem de upgrade (`OFFICE_FINANCE_PLAN_ERROR`).
3. **UI** — `PremiumFeatureUpsellScreen` ou `PremiumFeatureTeaserCard`; esconder item no menu via `filterDashboardNavPages` + `useDashboardNavPages`.
4. **PENDING** — `PendingCheckoutGate` + `needsBasicoCheckout`; APIs autenticadas retornam `checkout_required`.

## Ficheiros-chave

| Área | Caminho |
|------|---------|
| Flags e limites | `src/lib/plan-limits.ts` |
| Pré-checkout | `src/lib/basico-plan.ts` |
| Gate financeiro server | `src/lib/office-finance-access.ts` |
| Sessões simultâneas | `src/lib/access-session.ts` |
| Expor flags ao cliente | `src/app/actions/billing.ts` → `getMyPlanLimits` |
| Menu filtrado | `src/lib/dashboard-nav-filter.ts`, `src/hooks/use-dashboard-nav-pages.ts` |
| Upsell copy | `src/lib/premium-feature-upsell.ts` |
| Testes | `src/lib/plan-access-gates.test.ts`, `checkout-access.test.ts`, `onboarding-checkout.test.ts` |

## Skills relacionadas

- [`consultorio-financeiro`](../consultorio-financeiro/SKILL.md) — módulo `/dashboard/finances`
- [`clinical-chat-patient-context`](../clinical-chat-patient-context/SKILL.md) — Ester
- [`agenda-profissional-brasil-google`](../agenda-profissional-brasil-google/SKILL.md) — agenda Profissional+

## Funil de onboarding (crítico — anti-herança Free/Básico)

**Diretriz de negócio:** o plano Free acabou. Absolutamente NENHUM usuário nasce com plano Básico ou status ATIVO.

Fluxo correto: **cadastro → `/dashboard/planos` → Stripe Checkout → webhook ativa plano**.

| Momento | `User.plan` | `User.accountStatus` | `basicoCheckoutRequired` | `stripeSubscriptionId` | Acesso |
|---------|-------------|----------------------|--------------------------|------------------------|--------|
| Logo após signup | `null` | `INCOMPLETE` | `true` | `null` | só `/dashboard/planos` |
| Após `checkout.session.completed` | BASICO/PROFISSIONAL/… | `ACTIVE` | `false` | `sub_…` | dashboard completo |

### Regra de ouro (única fonte da verdade)

**Só** `src/app/api/stripe/webhook/route.ts` (eventos `checkout.session.completed` / `customer.subscription.*`) pode gravar plano comercial (`BASICO`…) e `accountStatus: ACTIVE`.

Signup (`auth.ts`), Google sync e admin (exceto influencer) **nunca** gravam BASICO/ATIVO.

### Herança maldita erradicada

1. `normalizePlanTier(null|PENDING)` **não** retorna mais `BASICO` — retorna `null`.
2. Schema: `plan String?` sem default; `accountStatus @default("INCOMPLETE")`.
3. Fallbacks `plan ?? "BASICO"` removidos dos caminhos de signup/admin display.

### Regras ao alterar

1. Signup grava `plan: null` + `accountStatus: "INCOMPLETE"` + `basicoCheckoutRequired: true`.
2. Só o webhook Stripe (e toggle influencer admin) promove o plano.
3. Não redirecionar `/dashboard/planos` → `/dashboard` com base só no nome do plano.
4. Admin: sem Stripe → badge `INCOMPLETE` / `Sem plano` (nunca ATIVO + Plano Básico).
5. Testes: `src/lib/onboarding-checkout.test.ts`, `checkout-access.test.ts`.
