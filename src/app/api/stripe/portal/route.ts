import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, STRIPE_PORTAL_RATE_LIMIT } from "@/lib/rate-limit";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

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

    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.id) {
      return NextResponse.json(
        { error: "Não autenticado. Faça login para continuar." },
        { status: 401 }
      );
    }

    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [
          { authUserId: authUser.id },
          { email: authUser.email ?? "" },
        ],
      },
      select: { id: true, name: true, email: true, stripeCustomerId: true },
    });

    if (!dbUser) {
      return NextResponse.json(
        { error: "Usuário não encontrado. Faça login novamente." },
        { status: 404 }
      );
    }

    const rl = await enforceRateLimit(
      `stripe-portal:${authUser.email}`,
      STRIPE_PORTAL_RATE_LIMIT,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Muitas tentativas. Tente em ${rl.resetIn}s.` },
        { status: 429 },
      );
    }

    if (!dbUser.stripeCustomerId) {
      return NextResponse.json(
        { error: "Nenhuma assinatura encontrada. Assine o plano PREMIUM primeiro." },
        { status: 400 }
      );
    }

    console.log(
      "[stripe/portal] Tentativa de abrir portal:",
      JSON.stringify({
        stripeMode,
        userId: dbUser.id,
        stripeCustomerId: dbUser.stripeCustomerId,
      })
    );

    let stripeCustomerId = dbUser.stripeCustomerId;
    try {
      await stripe.customers.retrieve(stripeCustomerId);
    } catch (error) {
      const isMissingCustomer =
        error instanceof Stripe.errors.StripeInvalidRequestError &&
        error.code === "resource_missing" &&
        error.param === "customer";
      const modeMismatch =
        error instanceof Error &&
        error.message.includes("a similar object exists in live mode");

      if (modeMismatch) {
        console.error(
          "[stripe/portal] Conflito Stripe mode/customer:",
          JSON.stringify({
            stripeMode,
            userId: dbUser.id,
            stripeCustomerId,
            message: error.message,
          })
        );
        return NextResponse.json(
          {
            error:
              "Conflito de ambiente Stripe: este usuário foi criado no modo LIVE, mas o servidor está usando chave TEST (ou vice-versa). Ajuste STRIPE_SECRET_KEY e os PRICE_IDs para o mesmo modo.",
          },
          { status: 409 }
        );
      }

      if (!isMissingCustomer) {
        throw error;
      }

      // Customer órfão no modo atual: recria para evitar erro 500.
      const recreatedCustomer = await stripe.customers.create({
        email: authUser.email ?? dbUser.email ?? undefined,
        name: dbUser.name ?? undefined,
        metadata: { userId: dbUser.id },
      });
      stripeCustomerId = recreatedCustomer.id;
      await prisma.user.update({
        where: { id: dbUser.id },
        data: { stripeCustomerId },
      });
      console.warn(
        "[stripe/portal] Customer Stripe recriado no modo atual:",
        JSON.stringify({
          stripeMode,
          userId: dbUser.id,
          previousStripeCustomerId: dbUser.stripeCustomerId,
          newStripeCustomerId: stripeCustomerId,
        })
      );
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: `${appUrl}/dashboard/planos`,
    });

    return NextResponse.json({
      url: session.url,
    });
  } catch (error) {
    console.error("[stripe/portal] Erro:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Erro ao abrir portal de assinatura.",
      },
      { status: 500 }
    );
  }
}
