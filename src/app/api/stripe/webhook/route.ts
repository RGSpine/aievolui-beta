import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

export async function POST(request: NextRequest) {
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
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;

        if (!session.subscription || typeof session.subscription !== "string") {
          console.warn("[stripe/webhook] checkout.session.completed sem subscription id");
          break;
        }

        const subscription = await stripe.subscriptions.retrieve(session.subscription);
        const priceId = subscription.items.data[0]?.price?.id ?? null;
        const periodEnd = subscription.current_period_end
          ? new Date(subscription.current_period_end * 1000)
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
          const planType = session.metadata?.planType === "STARTER" ? "STARTER" : "PRO";
          const planInterval =
            session.metadata?.interval === "ANNUAL" ? "ANNUAL" : "MONTHLY";
          await prisma.user.update({
            where: { id: dbUserId },
            data: {
              stripeSubscriptionId: subscription.id,
              stripePriceId: priceId,
              currentPeriodEnd: periodEnd,
              plan: planType,
              planInterval,
            },
          });
          console.log(`[stripe/webhook] Plano ${planType} (${planInterval}) ativado para userId=${dbUserId}`);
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
          await prisma.user.update({
            where: { id: user.id },
            data: {
              stripeSubscriptionId: null,
              stripePriceId: null,
              currentPeriodEnd: null,
              plan: "FREE",
              planInterval: null,
            },
          });
          console.log(`[stripe/webhook] Assinatura cancelada para userId=${user.id}`);
        } else {
          const priceId = subscription.items.data[0]?.price?.id ?? null;
          const periodEnd = subscription.current_period_end
            ? new Date(subscription.current_period_end * 1000)
            : null;
          const planType = subscription.metadata?.planType === "STARTER" ? "STARTER" : "PRO";
          const planInterval =
            subscription.metadata?.interval === "ANNUAL" ? "ANNUAL" : "MONTHLY";

          await prisma.user.update({
            where: { id: user.id },
            data: {
              stripePriceId: priceId,
              currentPeriodEnd: periodEnd,
              plan:
                subscription.status === "active" || subscription.status === "trialing"
                  ? planType
                  : "FREE",
              planInterval:
                subscription.status === "active" || subscription.status === "trialing"
                  ? planInterval
                  : null,
            },
          });
          console.log(
            `[stripe/webhook] Assinatura atualizada para userId=${user.id}, status=${subscription.status}`
          );
        }
        break;
      }

      default:
        console.log(`[stripe/webhook] Evento ignorado: ${event.type}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[stripe/webhook] Erro ao processar evento:", error);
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
