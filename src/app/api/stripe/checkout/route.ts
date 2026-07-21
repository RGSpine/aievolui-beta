import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import Stripe from "stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { canUseCheckoutCoupon } from "@/lib/coupon-eligibility";
import { resolveStripePromotionCode } from "@/lib/stripe-promotion-code";
import type { CheckoutPlanType, PlanTier } from "@/lib/plan-tier";
import { normalizePlanTier } from "@/lib/plan-tier";
import { resolveStripePriceId } from "@/lib/stripe-price-map";
import { BASICO_TRIAL_DAYS, needsBasicoCheckout } from "@/lib/basico-plan";

const CheckoutSchema = z.object({
  planType: z.enum(["BASICO", "PROFISSIONAL", "PREMIUM", "CONSULTORIO", "CLINICA"], {
    error: "planType inválido.",
  }),
  interval: z.enum(["MONTHLY", "ANNUAL"], { error: "interval deve ser 'MONTHLY' ou 'ANNUAL'" }),
  couponCode: z
    .string()
    .trim()
    .max(64, "Cupom inválido.")
    .optional()
    .transform((value) => value?.toUpperCase() ?? ""),
});

// Limite conservador para checkout: 5 tentativas por 10 minutos por IP/email
const CHECKOUT_RATE_LIMIT = { maxRequests: 5, windowSeconds: 600 };

export async function POST(request: NextRequest) {
  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const stripeMode = secretKey?.startsWith("sk_live_")
      ? "live"
      : secretKey?.startsWith("sk_test_")
        ? "test"
        : "unknown";

    if (!secretKey) {
      return NextResponse.json(
        { error: "Stripe não configurado (STRIPE_SECRET_KEY faltando)." },
        { status: 500 }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = CheckoutSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }
    const { planType, interval, couponCode } = parsed.data;

    const priceId = resolveStripePriceId(planType as CheckoutPlanType, interval);

    if (!priceId) {
      return NextResponse.json(
        { error: `Preço não configurado para ${planType} (${interval}).` },
        { status: 500 },
      );
    }

    // Autenticação obrigatória
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.id || !authUser?.email) {
      return NextResponse.json(
        { error: "Não autenticado. Faça login para continuar." },
        { status: 401 }
      );
    }

    // Rate limiting por email autenticado
    const rl = await enforceRateLimit(`checkout:${authUser.email}`, CHECKOUT_RATE_LIMIT);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Muitas tentativas de checkout. Aguarde ${rl.resetIn}s.` },
        { status: 429 }
      );
    }

    // Busca usuário no banco por authUserId ou email
    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [
          { authUserId: authUser.id },
          { email: authUser.email ?? "" },
        ],
      },
    });

    if (!dbUser) {
      return NextResponse.json(
        { error: "Usuário não encontrado. Complete seu cadastro." },
        { status: 404 }
      );
    }

    console.log(
      "[stripe/checkout] Iniciando checkout:",
      JSON.stringify({
        stripeMode,
        userId: dbUser.id,
        planType,
        interval,
        hasCouponCode: Boolean(couponCode),
      })
    );

    if (dbUser.isInfluencer) {
      return NextResponse.json(
        {
          error:
            "Seu acesso PRO é via parceria (influenciador). Não é necessário assinar nem pagar.",
        },
        { status: 403 }
      );
    }

    const currentPlan: PlanTier = normalizePlanTier(dbUser.plan);
    const checkoutPending = needsBasicoCheckout({
      basicoCheckoutRequired: dbUser.basicoCheckoutRequired,
      stripeSubscriptionId: dbUser.stripeSubscriptionId,
      isInfluencer: dbUser.isInfluencer,
      plan: dbUser.plan,
    });

    if (couponCode && !canUseCheckoutCoupon(currentPlan, checkoutPending)) {
      return NextResponse.json(
        {
          error:
            "Cupom disponível apenas no cadastro ou no primeiro upgrade a partir do plano Básico.",
        },
        { status: 400 },
      );
    }

    if (couponCode && dbUser.couponRedeemedAt) {
      return NextResponse.json(
        {
          error: "Você já utilizou um cupom anteriormente. Cada usuário pode usar apenas 1 cupom.",
          errorCode: "COUPON_ALREADY_USED",
        },
        { status: 400 }
      );
    }

    let promotionCodeId: string | null = null;
    if (couponCode) {
      const resolved = await resolveStripePromotionCode(couponCode);
      if (!resolved) {
        return NextResponse.json({ error: "Cupom inválido ou inativo." }, { status: 400 });
      }
      promotionCodeId = resolved.promotionCodeId;
    }

    const stripeCustomerId = dbUser.stripeCustomerId;

    const stripe = new Stripe(secretKey);

    // Stripe não permite `allow_promotion_codes` e `discounts` juntos — só um ou outro.
    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      mode: "subscription",
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: `${appUrl}/auth/checkout-complete?email=${encodeURIComponent(authUser.email)}`,
      cancel_url: `${appUrl}/dashboard/planos?from=signup&checkout=cancelled`,
      metadata: {
        userId: dbUser.id,
        planType,
        interval,
        couponCode,
      },
      subscription_data: {
        metadata: { userId: dbUser.id, planType, interval, couponCode },
        // Trial de 14 dias em todos os planos (não só Básico).
        trial_period_days: BASICO_TRIAL_DAYS,
      },
    };

    if (stripeCustomerId) {
      sessionParams.customer = stripeCustomerId;
    } else {
      // Evita criar Customer órfão na Stripe se o checkout falhar/cancelar.
      sessionParams.customer_email = authUser.email ?? undefined;
    }

    if (promotionCodeId) {
      sessionParams.discounts = [{ promotion_code: promotionCodeId }];
    } else {
      sessionParams.allow_promotion_codes = false;
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
    });
  } catch (error) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const stripeMode = secretKey?.startsWith("sk_live_")
      ? "live"
      : secretKey?.startsWith("sk_test_")
        ? "test"
        : "unknown";
    console.error("[stripe/checkout] Erro:", error);
    console.error("[stripe/checkout] Contexto:", JSON.stringify({ stripeMode }));
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Erro ao criar sessão de checkout.",
      },
      { status: 500 }
    );
  }
}
