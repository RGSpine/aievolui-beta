import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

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
      select: { stripeCustomerId: true },
    });

    if (!dbUser?.stripeCustomerId) {
      return NextResponse.json(
        { error: "Nenhuma assinatura encontrada. Assine o plano PRO primeiro." },
        { status: 400 }
      );
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: dbUser.stripeCustomerId,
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
