import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import Stripe from "stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { normalizePlanTier, planDisplayName } from "@/lib/plan-tier";
import {
  planIntervalFromStripePriceId,
  resolveStripePriceId,
  type PlanInterval,
} from "@/lib/stripe-price-map";

const DowngradeSchema = z.object({
  targetPlan: z.enum(["BASICO", "PROFISSIONAL"]),
});

const DOWNGRADE_RATE_LIMIT = { maxRequests: 5, windowSeconds: 600 };

export async function POST(request: NextRequest) {
  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      return NextResponse.json({ error: "Stripe não configurado." }, { status: 500 });
    }

    const parsed = DowngradeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const rl = await enforceRateLimit(`stripe-downgrade:${authUser.email}`, DOWNGRADE_RATE_LIMIT);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Muitas tentativas. Aguarde ${rl.resetIn}s.` },
        { status: 429 },
      );
    }

    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [{ authUserId: authUser.id }, { email: authUser.email }],
      },
      select: {
        id: true,
        plan: true,
        planInterval: true,
        stripeSubscriptionId: true,
        isInfluencer: true,
      },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
    }

    if (dbUser.isInfluencer) {
      return NextResponse.json(
        { error: "Conta PRO via parceria — não há assinatura para alterar." },
        { status: 403 },
      );
    }

    const currentPlan = normalizePlanTier(dbUser.plan);
    const { targetPlan } = parsed.data;

    if (!currentPlan) {
      return NextResponse.json(
        { error: "Conclua o checkout de um plano antes de fazer downgrade." },
        { status: 400 },
      );
    }

    if (currentPlan === "BASICO") {
      return NextResponse.json({ error: "Você já está no plano Básico." }, { status: 400 });
    }

    if (targetPlan === "PROFISSIONAL" && currentPlan !== "PREMIUM") {
      return NextResponse.json(
        { error: "Downgrade para Profissional só está disponível a partir do plano Premium." },
        { status: 400 },
      );
    }

    if (!dbUser.stripeSubscriptionId) {
      return NextResponse.json(
        { error: "Nenhuma assinatura Stripe encontrada para este usuário." },
        { status: 400 },
      );
    }

    const stripe = new Stripe(secretKey);
    const subscription = await stripe.subscriptions.retrieve(dbUser.stripeSubscriptionId);
    const primaryItem = subscription.items.data[0];
    if (!primaryItem) {
      return NextResponse.json({ error: "Assinatura sem itens de preço." }, { status: 400 });
    }

    const periodEndUnix = primaryItem.current_period_end;
    const periodEnd = periodEndUnix ? new Date(periodEndUnix * 1000) : null;
    const periodEndLabel = periodEnd
      ? new Intl.DateTimeFormat("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }).format(periodEnd)
      : "o fim do período pago";

    if (targetPlan === "BASICO") {
      await stripe.subscriptions.update(subscription.id, {
        cancel_at_period_end: true,
      });

      return NextResponse.json({
        success: true,
        targetPlan: "BASICO",
        message: `Downgrade para Básico agendado. Você mantém o plano ${planDisplayName(currentPlan)} até ${periodEndLabel}, sem estorno. Depois disso volta ao Básico.`,
        effectiveAt: periodEnd?.toISOString() ?? null,
      });
    }

    const interval: PlanInterval =
      dbUser.planInterval === "ANNUAL" || dbUser.planInterval === "MONTHLY"
        ? dbUser.planInterval
        : planIntervalFromStripePriceId(primaryItem.price.id) ?? "MONTHLY";

    const starterPriceId = resolveStripePriceId("PROFISSIONAL", interval);
    if (!starterPriceId) {
      return NextResponse.json(
        { error: "Preço Profissional não configurado no servidor." },
        { status: 500 },
      );
    }

    if (subscription.cancel_at_period_end) {
      await stripe.subscriptions.update(subscription.id, {
        cancel_at_period_end: false,
      });
    }

    const schedule = await stripe.subscriptionSchedules.create({
      from_subscription: subscription.id,
    });

    await stripe.subscriptionSchedules.update(schedule.id, {
      end_behavior: "release",
      phases: [
        {
          items: [{ price: primaryItem.price.id, quantity: 1 }],
          start_date: primaryItem.current_period_start,
          end_date: primaryItem.current_period_end,
        },
        {
          items: [{ price: starterPriceId, quantity: 1 }],
          start_date: primaryItem.current_period_end,
          metadata: { planType: "PROFISSIONAL", interval },
        },
      ],
    });

    return NextResponse.json({
      success: true,
      targetPlan: "PROFISSIONAL",
      message: `Downgrade para Profissional agendado. Você mantém o Premium até ${periodEndLabel}, sem estorno. O novo valor passa a valer no ciclo seguinte.`,
      effectiveAt: periodEnd?.toISOString() ?? null,
    });
  } catch (error) {
    console.error("[stripe/downgrade]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Erro ao agendar downgrade.",
      },
      { status: 500 },
    );
  }
}
