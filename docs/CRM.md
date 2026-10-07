# CRM / Customer Success (Camada B)

Painel interno para o dono da plataforma (`robertoguanaes@gmail.com` / `ADMIN_EMAIL`) acompanhar saúde de contas, churn e follow-up — sem depender só do Dashboard Stripe.

## Acesso

- UI: `/admin/crm` e `/admin/crm/[userId]`
- Auth: `requireAdmin()` nas Server Actions (`src/app/actions/crm.ts`)
- Dados clínicos/produto via Prisma (nunca REST Supabase no cliente)

## WhatsApp do founder (outreach)

Botão **Abrir WhatsApp** / **WhatsApp com este texto** abre `wa.me/{telefoneDoProfissional}?text=…` no aparelho/navegador logado com o WhatsApp pessoal do founder (`+55 16 99275-6619`). Não envia sozinho — confirma Enviar no app. Sem `User.phone` válido o botão fica desabilitado. Ao abrir, registra conversa OUTBOUND no CRM (`CrmWhatsAppButton` + `whatsapp-outreach.ts`).

## Modelo

| Peça | Onde |
|------|------|
| Perfil CS | `CrmAccountProfile` (health, churnRisk, estágio comercial, aha) |
| Alertas | `CrmAlert` + builders em `src/lib/crm/alerts.ts` |
| Mudanças de plano | `CrmPlanChangeEvent` (`recordCrmPlanChange`) |
| Cancel Stripe agendado | `User.stripeCancelAtPeriodEnd` + `markStripeCancelScheduled` |
| Notas / conversas / NPS | models + UI no detalhe da conta |

### Estágios

`TRIAL_ACTIVE` → `ENGAGED` → `OPPORTUNITY` → `CUSTOMER_PAID` → `AT_RISK` / `CHURNED` (+ `INFLUENCER`).

### Health (0–100) — Sprint B

Recência (30) + frequência 30d (15) + tendência MoM (20) + amplitude (15) + plan fit (10) + pagamento (10).  
Cancelamento agendado, falha de pagamento ou pago inativo ≥14d → churn `CRITICAL`.  
Lista ordenada por **priorityScore** = peso do churn × MRR.

## Cancelamento agendado (Stripe)

1. UI `cancelMySubscription` ou webhook `customer.subscription.updated` com `cancel_at_period_end`
2. `markStripeCancelScheduled` → flag + alerta `CANCEL_SCHEDULED` + evento de plano + e-mail CRITICAL
3. KPI **Cancelando** no overview; badge na lista; banner no detalhe
4. Fim do período / `subscription.deleted` → churn voluntário; alerta resolvido

**Importante:** `CANCEL_SCHEDULED` grava histórico mesmo com `fromPlan === toPlan` (acesso ainda ativo).

## Sync

| Gatilho | Comportamento |
|---------|----------------|
| Atividade produto (`scheduleCrmAccountSync`) | Sync assíncrono da conta |
| Botão **Sincronizar dados** | Stripe cancel reconcile + `syncAllCrmAccounts` |
| Cron `GET /api/cron/crm-sync` | Diário 09:00 UTC (`vercel.json`) — Bearer `CRON_SECRET` |

No sync: cria alertas faltantes, **auto-resolve** tipos gerenciados cujo sinal sumiu, notifica CRITICAL novos.

## Notificação ao admin

Novos alertas `severity: CRITICAL` → e-mail para `CRM_ALERT_EMAIL` (aceita vários separados por vírgula) ou `SAC_EMAIL` ou `ADMIN_EMAIL` (`src/lib/crm/notify-critical.ts`).  
Requer `EMAIL_USER` + `EMAIL_PASS`. Sem credenciais: log no servidor (fail-open).

## Alertas gerenciados (auto-resolve)

`NO_FIRST_EVOLUTION_48H`, `NO_PATIENT_7D`, `TRIAL_ENGAGED_UPSELL`, `PLAN_LIMIT_NEAR`, `INACTIVE_10D`, `INACTIVE_14D_PAID`, `CANCEL_SCHEDULED`, `RENEWAL_7D`, `UPSELL_FINANCE`.

Suporte (`SUPPORT_BUG_REPORT` / `SUPPORT_COMPLAINT`) **não** auto-resolve — fechar manualmente no CRM.

## Env

| Var | Uso |
|-----|-----|
| `CRON_SECRET` | Auth do cron CRM |
| `EMAIL_USER` / `EMAIL_PASS` | SMTP Gmail alertas |
| `CRM_ALERT_EMAIL` | Destino(s) dos alertas CRITICAL; vários e-mails separados por vírgula (senão SAC / ADMIN) |
| `STRIPE_SECRET_KEY` | Reconcile `cancel_at_period_end` |
| `NEXT_PUBLIC_APP_URL` | Link no e-mail para `/admin/crm/[userId]` |

## Arquivos-chave

- `src/lib/crm/*`
- `src/app/actions/crm.ts`
- `src/app/admin/crm/*`
- `src/app/api/cron/crm-sync/route.ts`
- `src/app/api/stripe/webhook/route.ts` (assinatura)

## Sprint B (entregue no código)

| Item | Onde |
|------|------|
| `invoice.payment_failed` / `invoice.paid` | webhook + `payment-failed.ts` |
| Tendência MoM | `evolutionsPrev30Days` + `usageTrend` no health |
| Priority × MRR | `priority.ts` + sort da lista |
| Playbooks | `playbooks.ts` + detalhe da conta |
| Renovações 30d | overview + fila no `/admin/crm` |

## Roadmap (Sprint C)

1. NPS D7/D30 automatizado  
2. Outcome de intervenção (saved / churned)  
3. NRR no overview  
4. Pacientes B2C no funil (quando billing B2C estiver ativo)

Ver também skill `.cursor/skills/crm-customer-success/SKILL.md`.
