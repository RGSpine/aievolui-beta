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

| Plano | Código Prisma | Tier efetivo (`effectivePlanForFeatures`) | Sessões simultâneas |
|-------|---------------|-------------------------------------------|---------------------|
| Básico | `BASICO` | `BASICO` | 1 |
| Profissional | `PROFISSIONAL` | `PROFISSIONAL` | 1 |
| Premium | `PREMIUM` | `PREMIUM` | 1 |
| Consultório | `CONSULTORIO` | `PREMIUM` (features) | **3** |
| Clínica | `CLINICA` | `PREMIUM` (features) | **6** |
| Pré-pagamento | `PENDING` | limites zero + flags negadas | ∞ (não expulsar checkout) |

**Regra:** Premium, Consultório e Clínica têm **todas** as features Premium. Consultório/Clínica diferem só no teto de dispositivos (`getMaxConcurrentSessionsForPlan` em `access-session.ts`).

## Limites numéricos (`getPlanLimits`)

| | Básico | Profissional | Premium+ |
|---|--------|--------------|----------|
| Evoluções/mês | 20 | 80 | ∞ |
| Pacientes | 10 | 100 | ∞ |
| Áudio/gravação | 2 min | 3 min | 6 min |
| Imagens na evolução | não | não | sim |
| Docs IA/mês (aba Exames) | 5 | ilimitado | ilimitado |

`PENDING` → `PENDING_CHECKOUT_LIMITS` (zero; ver `basico-plan.ts`).

## Matriz de features (`src/lib/plan-limits.ts`)

### Profissional ou superior (`isProfissionalOrAbove`)

- Perfil clínico avançado, metas, homônimos, Evolução Visual
- Agenda: intake áudio/foto, cores amarelo/verde, **projeção financeira na semana** (≠ Consultório financeiro)
- Visão em merge de documentos
- Anexos imagem/PDF no extrator financeiro **só após ter Premium** (módulo bloqueado abaixo)

### Premium ou superior (`isPremiumFeatureTier` → flags abaixo)

| Flag | Rota / área |
|------|-------------|
| `canUseOfficeFinance` | `/dashboard/finances`, `clinic-finances.ts`, fiscal-*, `/api/finance-agent`, `/api/office-finance/*` |
| `canUseFinanceAssistant` | Agente IA dentro do financeiro (alias de `canUseOfficeFinance`) |
| `canUsePatientClinicalChat` | `/dashboard/clinical-chat`, Ester |
| `canUsePatientExamFolder` | Upload manual pasta de exames |
| `canUseAgendaReports` | Relatórios voz/texto da agenda |
| `canUsePrioritySupport` | WhatsApp prioritário |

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
| Testes | `src/lib/plan-access-gates.test.ts`, `src/lib/checkout-access.test.ts` |

## Skills relacionadas

- [`consultorio-financeiro`](../consultorio-financeiro/SKILL.md) — módulo `/dashboard/finances`
- [`clinical-chat-patient-context`](../clinical-chat-patient-context/SKILL.md) — Ester
- [`agenda-profissional-brasil-google`](../agenda-profissional-brasil-google/SKILL.md) — agenda Profissional+

## Ao alterar planos

1. Atualizar `LIMITS` e flags em `plan-limits.ts`.
2. Cards públicos em `plan-pricing-display.ts`.
3. Stripe/webhook se novo tier.
4. Testes em `plan-access-gates.test.ts`.
5. Atualizar **esta skill** se a matriz mudar.
