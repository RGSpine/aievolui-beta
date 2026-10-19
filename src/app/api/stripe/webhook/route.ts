import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import {
  planIntervalFromStripePriceId,
  planTierFromStripePriceId,
} from "@/lib/stripe-price-map";
import { normalizePlanTier, type PlanTier } from "@/lib/plan-tier";
import { scheduleCrmAccountSync, scheduleCrmPlanChange } from "@/lib/crm/touch";
import {
  clearStripeCancelScheduled,
  markStripeCancelScheduled,
} from "@/lib/crm/cancel-scheduled";
import {
  clearStripePaymentFailed,
  markStripePaymentFailed,
} from "@/lib/crm/payment-failed";
import { ensureShowcaseProfileForUser } from "@/lib/marketplace/ensure-showcase-profile";
import {
  pauseStripeBillingForInfluencer,
  subscriptionCollectsPayment,
} from "@/lib/stripe-influencer-pause";

/**
 * REGRA DE OURO — única fonte da verdade para ativar plano comercial:
 * Este webhook (checkout.session.completed / subscription.*) é o ÚNICO
 * caminho de aplicação autorizado a gravar `User.plan` = BASICO|PROFISSIONAL|…
 * e `User.accountStatus` = ACTIVE após pagamento.
 *
 * Signup/auth NUNCA deve gravar plano comercial nem ACTIVE.
 */

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

export async function POST(request: NextRequest) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const stripeMode = secretKey?.startsWith("sk_live_")
    ? "live"
    : secretKey?.startsWith("sk_test_")
      ? "test"
      : "unknown";
  if (!webhookSecret) {
    console.error("[stripe/webhook] STRIPE_WEBHOOK_SECRET não configurado.");
    return NextResponse.json(
      { error: "Webhook não configurado." },
      { status: 500 }
    );
  }

  // O body deve ser lido como texto para validação da assinatura
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Assinatura ausente." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Webhook inválido";
    console.error("[stripe/webhook] Erro na verificação:", msg);
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  try {
    console.log(
      "[stripe/webhook] Evento recebido:",
      JSON.stringify({
        stripeMode,
        eventType: event.type,
        eventId: event.id,
      })
    );
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;

        if (!session.subscription || typeof session.subscription !== "string") {
          console.warn("[stripe/webhook] checkout.session.completed sem subscription id");
          break;
        }

        const subscription = await stripe.subscriptions.retrieve(
          session.subscription
        );
        const primaryItem = subscription.items?.data?.[0];
        const priceId = primaryItem?.price?.id ?? null;
        const periodEndUnix = primaryItem?.current_period_end;
        const periodEnd = periodEndUnix
          ? new Date(periodEndUnix * 1000)
          : null;

        // userId pode vir do metadata (nosso id) ou precisamos buscar pelo customer
        let dbUserId = session.metadata?.userId;
        if (!dbUserId && session.customer) {
          const customerId =
            typeof session.customer === "string"
              ? session.customer
              : session.customer.id;
          const user = await prisma.user.findFirst({
            where: { stripeCustomerId: customerId },
          });
          dbUserId = user?.id;
        }

        if (dbUserId) {
          const existing = await prisma.user.findUnique({
            where: { id: dbUserId },
            select: { isInfluencer: true, couponRedeemedAt: true, plan: true },
          });
          if (existing?.isInfluencer) {
            console.log(
              `[stripe/webhook] checkout.session.completed ignorado — userId=${dbUserId} é influenciador`
            );
            break;
          }
          // Resolve plano: metadata do checkout (fonte) + price_id (confirmação).
          // Nunca fallback para BASICO — isso virava limite de 1 sessão no Consultório.
          const fromMeta = normalizePlanTier(session.metadata?.planType);
          const fromPrice = planTierFromStripePriceId(priceId);
          const planType = fromMeta ?? fromPrice;
          if (!planType) {
            console.error(
              "[stripe/webhook] checkout.session.completed sem planType/price mapeável:",
              JSON.stringify({
                metadataPlanType: session.metadata?.planType,
                priceId,
                envKeys: {
                  consultorioMonthly: Boolean(
                    process.env.STRIPE_CONSULTORIO_MONTHLY_PRICE_ID ||
                      process.env.STRIPE_STARTER_CLINICA_MONTHLY_PRICE_ID,
                  ),
                  consultorioAnnual: Boolean(
                    process.env.STRIPE_CONSULTORIO_ANNUAL_PRICE_ID ||
                      process.env.STRIPE_STARTER_CLINICA_ANNUAL_PRICE_ID,
                  ),
                },
              }),
            );
            break;
          }
          if (fromMeta && fromPrice && fromMeta !== fromPrice) {
            console.warn(
              `[stripe/webhook] Divergência metadata=${fromMeta} vs price=${fromPrice}; usando metadata.`,
            );
          }
          const planInterval =
            session.metadata?.interval === "ANNUAL"
              ? "ANNUAL"
              : planIntervalFromStripePriceId(priceId) ?? "MONTHLY";
          const couponCode = (session.metadata?.couponCode ?? "").trim().toUpperCase();
          const customerId =
            typeof session.customer === "string"
              ? session.customer
              : session.customer?.id ?? null;
          // ÚNICA autoridade para ativar plano comercial + accountStatus ACTIVE.
          await prisma.user.update({
            where: { id: dbUserId },
            data: {
              stripeSubscriptionId: subscription.id,
              stripePriceId: priceId,
              currentPeriodEnd: periodEnd,
              plan: planType,
              accountStatus: "ACTIVE",
              planInterval,
              basicoCheckoutRequired: false,
              ...(customerId ? { stripeCustomerId: customerId } : {}),
              ...(couponCode && !existing?.couponRedeemedAt
                ? {
                    couponRedemptionCode: couponCode,
                    couponRedeemedAt: new Date(),
                  }
                : {}),
            },
          });
          if (couponCode) {
            console.log(
              "[stripe/webhook] Cupom aplicado com sucesso:",
              JSON.stringify({
                stripeMode,
                userId: dbUserId,
                couponCode,
                planType,
                planInterval,
                checkoutSessionId: session.id,
                subscriptionId: subscription.id,
              })
            );
          }
          console.log(
            `[stripe/webhook] Plano ${planType} (${planInterval}) ativado para userId=${dbUserId} priceId=${priceId}`,
          );
          scheduleCrmPlanChange({
            userId: dbUserId,
            fromPlan: existing?.plan ?? "INCOMPLETE",
            toPlan: planType,
            reason: couponCode ? "COUPON" : "UPGRADE_USAGE",
            source: "STRIPE_WEBHOOK",
            stripeEventId: event.id,
          });
          scheduleCrmAccountSync(dbUserId);
          await ensureShowcaseProfileForUser(dbUserId);
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === "string"
            ? invoice.customer
            : invoice.customer?.id ?? null;
        if (!customerId) break;

        const user = await prisma.user.findFirst({
          where: { stripeCustomerId: customerId },
          select: { id: true, isInfluencer: true },
        });
        if (!user || user.isInfluencer) break;

        await markStripePaymentFailed({
          userId: user.id,
          attemptCount: invoice.attempt_count,
          amountDueCents: invoice.amount_due,
          stripeInvoiceId: invoice.id,
          stripeEventId: event.id,
        });
        console.log(
          `[stripe/webhook] payment_failed userId=${user.id} attempts=${invoice.attempt_count}`,
        );
        break;
      }

      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === "string"
            ? invoice.customer
            : invoice.customer?.id ?? null;
        if (!customerId) break;
        const user = await prisma.user.findFirst({
          where: { stripeCustomerId: customerId },
          select: { id: true },
        });
        if (user) {
          await clearStripePaymentFailed(user.id);
        }
        break;
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId =
          typeof subscription.customer === "string"
            ? subscription.customer
            : subscription.customer?.id ?? null;

        const user = await prisma.user.findFirst({
          where: {
            OR: [
              { stripeSubscriptionId: subscription.id },
              ...(customerId ? [{ stripeCustomerId: customerId }] : []),
            ],
          },
        });

        if (!user) {
          console.warn(
            `[stripe/webhook] Usuário não encontrado para subscription=${subscription.id}`
          );
          break;
        }

        if (event.type === "customer.subscription.deleted") {
          if (user.isInfluencer) {
            await prisma.user.update({
              where: { id: user.id },
              data: {
                stripeSubscriptionId: null,
                stripePriceId: null,
                currentPeriodEnd: null,
                planInterval: null,
                plan: "PREMIUM",
                accountStatus: "ACTIVE",
                stripeCancelAtPeriodEnd: false,
              },
            });
            console.log(
              `[stripe/webhook] Assinatura cancelada; userId=${user.id} mantém PRO (influenciador)`
            );
            await ensureShowcaseProfileForUser(user.id);
          } else {
            const fromPlan = user.plan;
            await prisma.user.update({
              where: { id: user.id },
              data: {
                stripeSubscriptionId: null,
                stripePriceId: null,
                currentPeriodEnd: null,
                plan: "NONE",
                accountStatus: "INCOMPLETE",
                planInterval: null,
                basicoCheckoutRequired: true,
                stripeCancelAtPeriodEnd: false,
              },
            });
            console.log(`[stripe/webhook] Assinatura cancelada para userId=${user.id}`);
            scheduleCrmPlanChange({
              userId: user.id,
              fromPlan: fromPlan ?? "NONE",
              toPlan: "NONE",
              reason: "CHURN_VOLUNTARY",
              source: "STRIPE_WEBHOOK",
              stripeEventId: event.id,
            });
          }
          await prisma.crmAlert.updateMany({
            where: {
              userId: user.id,
              alertType: { in: ["CANCEL_SCHEDULED", "PAYMENT_FAILED"] },
              status: { in: ["OPEN", "ACKNOWLEDGED"] },
            },
            data: { status: "RESOLVED", resolvedAt: new Date() },
          }).catch(() => undefined);
          scheduleCrmAccountSync(user.id);
        } else if (user.isInfluencer) {
          // Parceria: mantém Premium e, se a Stripe ainda for cobrar, pausa a coleta.
          // O webhook é a rede de segurança caso o toggle admin e a Stripe cheguem fora de ordem.
          if (subscriptionCollectsPayment(subscription)) {
            await pauseStripeBillingForInfluencer({
              stripeCustomerId: customerId,
              stripeSubscriptionId: subscription.id,
            });
          }
          const primaryItem = subscription.items.data?.[0];
          const periodEndUnix = primaryItem?.current_period_end;
          await prisma.user.update({
            where: { id: user.id },
            data: {
              plan: "PREMIUM",
              accountStatus: "ACTIVE",
              basicoCheckoutRequired: false,
              stripeSubscriptionId: subscription.id,
              ...(customerId ? { stripeCustomerId: customerId } : {}),
              stripePriceId: primaryItem?.price?.id ?? null,
              currentPeriodEnd: periodEndUnix
                ? new Date(periodEndUnix * 1000)
                : null,
              stripeCancelAtPeriodEnd: false,
            },
          });
          console.log(
            `[stripe/webhook] Assinatura de influencer userId=${user.id} status=${subscription.status} pause=${Boolean(subscription.pause_collection)}`,
          );
          await ensureShowcaseProfileForUser(user.id);
          scheduleCrmAccountSync(user.id);
        } else {
          const fromPlan = user.plan;
          const primaryItem = subscription.items.data?.[0];
          const priceId = primaryItem?.price?.id ?? null;
          const periodEndUnix = primaryItem?.current_period_end;
          const periodEnd = periodEndUnix
            ? new Date(periodEndUnix * 1000)
            : null;
          const planFromPrice = planTierFromStripePriceId(priceId);
          const intervalFromPrice = planIntervalFromStripePriceId(priceId);
          const planFromMeta = normalizePlanTier(subscription.metadata?.planType);
          const planType = planFromPrice ?? planFromMeta;
          const planInterval =
            intervalFromPrice ??
            (subscription.metadata?.interval === "ANNUAL" ? "ANNUAL" : "MONTHLY");

          const active =
            subscription.status === "active" || subscription.status === "trialing";
          const nextPlan = active
            ? planType
            : user.isInfluencer
              ? "PREMIUM"
              : "NONE";
          if (active && !planType) {
            console.error(
              `[stripe/webhook] subscription.updated ativa sem plano mapeável userId=${user.id} priceId=${priceId}`,
            );
            break;
          }
          const nextStatus = active || user.isInfluencer ? "ACTIVE" : "INCOMPLETE";
          const cancelAtPeriodEnd = Boolean(subscription.cancel_at_period_end) && active;
          const wasCancelScheduled = user.stripeCancelAtPeriodEnd === true;

          await prisma.user.update({
            where: { id: user.id },
            data: {
              stripePriceId: priceId,
              currentPeriodEnd: periodEnd,
              plan: nextPlan as string,
              accountStatus: nextStatus,
              planInterval: active ? planInterval : null,
              basicoCheckoutRequired: active ? false : true,
              ...(active
                ? {}
                : { stripeSubscriptionId: null, stripeCancelAtPeriodEnd: false }),
            },
          });
          console.log(
            `[stripe/webhook] Assinatura atualizada userId=${user.id} status=${subscription.status} plan=${nextPlan} cancelAtPeriodEnd=${cancelAtPeriodEnd}`,
          );

          if (cancelAtPeriodEnd && !user.isInfluencer) {
            // mark* grava flag + alerta CRM + evento CANCEL_SCHEDULED (idempotente).
            await markStripeCancelScheduled({
              userId: user.id,
              fromPlan: fromPlan ?? "NONE",
              currentPeriodEnd: periodEnd,
              source: "STRIPE_WEBHOOK",
              stripeEventId: event.id,
            });
          } else if (!cancelAtPeriodEnd && wasCancelScheduled) {
            await clearStripeCancelScheduled(user.id);
          }

          await ensureShowcaseProfileForUser(user.id);

          if (fromPlan !== nextPlan) {
            scheduleCrmPlanChange({
              userId: user.id,
              fromPlan: fromPlan ?? "NONE",
              toPlan: (nextPlan as string) ?? "NONE",
              reason: active ? "UPGRADE_USAGE" : "CHURN_PAYMENT_FAILED",
              source: "STRIPE_WEBHOOK",
              stripeEventId: event.id,
            });
          }
          scheduleCrmAccountSync(user.id);
        }
        break;
      }

      default:
        console.log(`[stripe/webhook] Evento ignorado: ${event.type}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[stripe/webhook] Erro ao processar evento:", error);
    console.error("[stripe/webhook] Contexto:", JSON.stringify({ stripeMode }));
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Erro ao processar webhook.",
      },
      { status: 500 }
    );
  }
}
