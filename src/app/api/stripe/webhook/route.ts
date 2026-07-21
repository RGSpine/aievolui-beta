import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import {
  planIntervalFromStripePriceId,
  planTierFromStripePriceId,
} from "@/lib/stripe-price-map";
import { normalizePlanTier, type PlanTier } from "@/lib/plan-tier";
import { scheduleCrmAccountSync, scheduleCrmPlanChange } from "@/lib/crm/touch";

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
          const planType: PlanTier = normalizePlanTier(session.metadata?.planType);
          const planInterval =
            session.metadata?.interval === "ANNUAL" ? "ANNUAL" : "MONTHLY";
          const couponCode = (session.metadata?.couponCode ?? "").trim().toUpperCase();
          const customerId =
            typeof session.customer === "string"
              ? session.customer
              : session.customer?.id ?? null;
          await prisma.user.update({
            where: { id: dbUserId },
            data: {
              stripeSubscriptionId: subscription.id,
              stripePriceId: priceId,
              currentPeriodEnd: periodEnd,
              plan: planType,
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
          console.log(`[stripe/webhook] Plano ${planType} (${planInterval}) ativado para userId=${dbUserId}`);
          scheduleCrmPlanChange({
            userId: dbUserId,
            fromPlan: existing?.plan ?? "BASICO",
            toPlan: planType,
            reason: couponCode ? "COUPON" : "UPGRADE_USAGE",
            source: "STRIPE_WEBHOOK",
            stripeEventId: event.id,
          });
          scheduleCrmAccountSync(dbUserId);
        }
        break;
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;

        const user = await prisma.user.findFirst({
          where: { stripeSubscriptionId: subscription.id },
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
              },
            });
            console.log(
              `[stripe/webhook] Assinatura cancelada; userId=${user.id} mantém PRO (influenciador)`
            );
          } else {
            const fromPlan = user.plan;
            await prisma.user.update({
              where: { id: user.id },
              data: {
                stripeSubscriptionId: null,
                stripePriceId: null,
                currentPeriodEnd: null,
                plan: "PENDING",
                planInterval: null,
                basicoCheckoutRequired: true,
              },
            });
            console.log(`[stripe/webhook] Assinatura cancelada para userId=${user.id}`);
            scheduleCrmPlanChange({
              userId: user.id,
              fromPlan,
              toPlan: "PENDING",
              reason: "CHURN_VOLUNTARY",
              source: "STRIPE_WEBHOOK",
              stripeEventId: event.id,
            });
          }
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
          const planType: PlanTier =
            planFromPrice !== "BASICO"
              ? planFromPrice
              : normalizePlanTier(subscription.metadata?.planType);
          const planInterval =
            intervalFromPrice ??
            (subscription.metadata?.interval === "ANNUAL" ? "ANNUAL" : "MONTHLY");

          const active =
            subscription.status === "active" || subscription.status === "trialing";
          const nextPlan = active
            ? planType
            : user.isInfluencer
              ? "PREMIUM"
              : "BASICO";

          await prisma.user.update({
            where: { id: user.id },
            data: {
              stripePriceId: priceId,
              currentPeriodEnd: periodEnd,
              plan: nextPlan,
              planInterval: active ? planInterval : null,
              basicoCheckoutRequired: active ? false : user.basicoCheckoutRequired,
            },
          });
          console.log(
            `[stripe/webhook] Assinatura atualizada para userId=${user.id}, status=${subscription.status}`
          );
          if (fromPlan !== nextPlan) {
            scheduleCrmPlanChange({
              userId: user.id,
              fromPlan,
              toPlan: nextPlan,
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
