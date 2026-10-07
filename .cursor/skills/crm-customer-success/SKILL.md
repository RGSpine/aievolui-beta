---
name: crm-customer-success
description: >-
  CRM / Customer Success (Camada B) do AI.Evolui: health score, estágios comerciais,
  alertas, cancelamento Stripe agendado, sync/cron e notificação ao admin
  (robertoguanaes@gmail.com). Usar ao editar src/lib/crm/*, src/app/actions/crm.ts,
  src/app/admin/crm/*, webhook Stripe de assinatura, cron crm-sync, ou docs/CRM.md.
  Gatilhos: CRM, churn, CANCEL_SCHEDULED, health score, markStripeCancelScheduled,
  syncCrmAccount, follow-up retenção, alerta CRITICAL.
---

# CRM — Customer Success (Camada B)

## Objetivo

Dar ao **dono da plataforma** visibilidade e follow-up de profissionais em risco (inatividade, limites, cancelamento Stripe) sem abrir só o Dashboard Stripe.

## Princípios

1. **Só admin** — Server Actions com `requireAdmin()`; UI em `/admin/crm`.
2. **Produto → sinais → score** — Prisma + sync; sem REST clínico no cliente.
3. **Lagging + leading** — cancel request é lagging (agir rápido); inatividade/uso são leading.
4. **Fail-open em notify** — falha de e-mail não quebra webhook/sync.
5. **Cancel agendado ≠ churn** — plano segue até `currentPeriodEnd`; evento `CANCEL_SCHEDULED` com mesmo from/to plano é válido.

## Fluxo cancelamento

```
UI cancel / Stripe cancel_at_period_end
  → markStripeCancelScheduled (flag + alerta CRITICAL + e-mail + evento)
  → syncCrmAccount (AT_RISK, health CRITICAL)
  → admin follow-up no CRM
  → subscription.deleted → CHURN_VOLUNTARY + limpa flag
```

Reativação (`cancel_at_period_end` false) → `clearStripeCancelScheduled`.

## Sync

- `scheduleCrmAccountSync(userId)` — fire-and-forget após atividade.
- `refreshAllCrmData` — Stripe reconcile + todas as contas.
- Cron `GET /api/cron/crm-sync` (09:00 UTC, `CRON_SECRET`) — mesma reconcile + sync.

`syncAlerts`: cria faltantes; resolve tipos em `CRM_MANAGED_ALERT_TYPES` cujo sinal sumiu; notifica CRITICAL novos.

## Sprint B

- `invoice.payment_failed` → `markStripePaymentFailed` (alerta + notify se 2ª tentativa)
- `invoice.paid` → `clearStripePaymentFailed`
- Health com MoM (`usageTrend`) + `paymentHealth`
- Lista por `priorityScore` (risco × MRR)
- Playbooks no detalhe; fila renovações 30d no overview

## Arquivos

| Área | Path |
|------|------|
| Health / churn | `src/lib/crm/health-score.ts` |
| Alertas | `src/lib/crm/alerts.ts` |
| Cancel Stripe | `src/lib/crm/cancel-scheduled.ts` |
| Notify admin | `src/lib/crm/notify-critical.ts` |
| Sync | `src/lib/crm/sync-account.ts` |
| Actions UI | `src/app/actions/crm.ts` |
| Páginas | `src/app/admin/crm/` |
| Cron | `src/app/api/cron/crm-sync/route.ts` |
| Docs | `docs/CRM.md` |

## Ao alterar

- Novo alerta: adicionar em `buildCrmAlertsForAccount` **e** em `CRM_MANAGED_ALERT_TYPES` se deve auto-resolver.
- Novo motivo de plano com from===to: incluir em `SAME_PLAN_ALLOWED_REASONS` em `recordCrmPlanChange`.
- Não usar `SUPABASE_SERVICE_ROLE` no cliente; secrets sem `NEXT_PUBLIC_`.
- Após schema CRM: `npx prisma migrate deploy`.

## Testes manuais

1. Conta com `cancel_at_period_end` → aparece em Cancelando + e-mail CRITICAL (se SMTP ok).
2. Usuário volta a usar → `INACTIVE_*` resolve no próximo sync.
3. `curl -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/crm-sync`.
