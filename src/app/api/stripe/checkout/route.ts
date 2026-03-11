import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const PRICE_KEYS = {
  STARTER_MONTHLY: "STRIPE_STARTER_MONTHLY_PRICE_ID",
  STARTER_ANNUAL: "STRIPE_STARTER_ANNUAL_PRICE_ID",
  PRO_MONTHLY: "STRIPE_PRO_MONTHLY_PRICE_ID",
  PRO_ANNUAL: "STRIPE_PRO_ANNUAL_PRICE_ID",
} as const;

export async function POST(request: NextRequest) {
  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    if (!secretKey) {
      return NextResponse.json(
        { error: "Stripe não configurado (STRIPE_SECRET_KEY faltando)." },
        { status: 500 }
      );
    }

    let body: { planType?: string; interval?: string } = {};
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Corpo da requisição inválido. Envie planType e interval." },
        { status: 400 }
      );
    }

    const planType = body.planType === "STARTER" || body.planType === "PRO" ? body.planType : null;
    const interval = body.interval === "MONTHLY" || body.interval === "ANNUAL" ? body.interval : null;

    if (!planType || !interval) {
      return NextResponse.json(
        { error: "Envie planType (STARTER ou PRO) e interval (MONTHLY ou ANNUAL)." },
        { status: 400 }
      );
    }

    const key =
      planType === "STARTER"
        ? interval === "MONTHLY"
          ? PRICE_KEYS.STARTER_MONTHLY
          : PRICE_KEYS.STARTER_ANNUAL
        : interval === "MONTHLY"
          ? PRICE_KEYS.PRO_MONTHLY
          : PRICE_KEYS.PRO_ANNUAL;
    const priceId = process.env[key];

    if (!priceId) {
      return NextResponse.json(
        { error: `Preço não configurado (${key}).` },
        { status: 500 }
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

    // Busca usuário no banco por authUserId ou email
    let dbUser = await prisma.user.findFirst({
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

    let stripeCustomerId = dbUser.stripeCustomerId;

    // Se não tem Customer na Stripe, cria um
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: authUser.email ?? undefined,
        name: dbUser.name ?? undefined,
        metadata: { userId: dbUser.id },
      });
      stripeCustomerId = customer.id;

      await prisma.user.update({
        where: { id: dbUser.id },
        data: { stripeCustomerId },
      });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: stripeCustomerId,
      allow_promotion_codes: true,
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: `${appUrl}/dashboard?checkout=success`,
      cancel_url: `${appUrl}/dashboard?checkout=cancelled`,
      metadata: {
        userId: dbUser.id,
        planType,
        interval,
      },
      subscription_data: {
        metadata: { userId: dbUser.id, planType, interval },
      },
    });

    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
    });
  } catch (error) {
    console.error("[stripe/checkout] Erro:", error);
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
