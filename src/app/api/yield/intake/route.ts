import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  aiBillingRateLimitMessage,
  enforceAiBillingRateLimit,
} from "@/lib/ai-billing-rate-limit";
import { getRequestClientIp } from "@/lib/request-client-ip";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { processYieldIntakeForUser } from "@/server/services/yield-intake";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const rl = await enforceAiBillingRateLimit({
      userKey: authUser.email.toLowerCase(),
      ip: getRequestClientIp(request.headers),
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: aiBillingRateLimitMessage(rl.resetIn) },
        { status: 429 },
      );
    }

    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [{ authUserId: authUser.id }, { email: authUser.email }],
      },
      select: { id: true, plan: true, email: true, isInfluencer: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Utilizador não encontrado." }, { status: 403 });
    }

    const formData = await request.formData();
    const result = await processYieldIntakeForUser(dbUser, formData);

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result.error,
          summary: result.summary ?? null,
          confidenceOverall: result.confidenceOverall ?? null,
        },
        { status: result.status },
      );
    }

    return NextResponse.json({
      ok: true,
      action: result.action,
      enabled: result.enabled,
      offered: result.offered,
      withdrawn: result.withdrawn,
      windowsSaved: result.windowsSaved,
      windowsDeleted: result.windowsDeleted,
      errors: result.errors,
      summary: result.summary,
      confidenceOverall: result.confidenceOverall,
      dashboard: result.dashboard,
    });
  } catch (err) {
    logger.error("API yield/intake falhou", { err });
    return NextResponse.json(
      { error: "Falha ao processar comando de gestão inteligente." },
      { status: 500 },
    );
  }
}
