import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import {
  enforceRateLimit,
  CLINICAL_RECOMMENDATIONS_RATE_LIMIT,
} from "@/lib/rate-limit";
import { canUsePatientClinicalChat } from "@/lib/plan-limits";
import { ESTER_PREMIUM_ERROR } from "@/lib/clinical-chat/ester-branding";
import { runClinicalRecommendations } from "@/lib/clinical-chat/run-clinical-recommendations";
import { logger } from "@/lib/logger";

const QuerySchema = z.object({
  refresh: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return NextResponse.json(
        { success: false, error: "Não autenticado." },
        { status: 401 },
      );
    }

    const parsedQuery = QuerySchema.safeParse({
      refresh: request.nextUrl.searchParams.get("refresh") ?? undefined,
    });
    const refresh = parsedQuery.success ? parsedQuery.data.refresh : false;

    if (refresh) {
      const rl = await enforceRateLimit(
        `clinical-recommendations:${authUser.email}`,
        CLINICAL_RECOMMENDATIONS_RATE_LIMIT,
      );
      if (!rl.allowed) {
        return NextResponse.json(
          {
            success: false,
            error: `Muitas atualizações. Tente novamente em ${rl.resetIn}s.`,
          },
          { status: 429 },
        );
      }
    }

    const dbUser = await prisma.user.findFirst({
      where: { OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }] },
      select: { id: true, plan: true, email: true, isInfluencer: true },
    });

    if (!dbUser?.id) {
      return NextResponse.json(
        { success: false, error: "Usuário não encontrado." },
        { status: 404 },
      );
    }

    if (!canUsePatientClinicalChat(dbUser.plan, dbUser.email, dbUser.isInfluencer)) {
      return NextResponse.json({ success: false, error: ESTER_PREMIUM_ERROR }, { status: 403 });
    }

    const result = await runClinicalRecommendations(dbUser.id, { refresh });

    if (!result.ok) {
      return NextResponse.json({
        success: false,
        code: result.code,
        error: result.message,
      });
    }

    return NextResponse.json({
      success: true,
      recommendations: result.data,
    });
  } catch (error) {
    logger.error("[clinical-chat/recommendations]", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { success: false, error: "Erro ao carregar indicações." },
      { status: 500 },
    );
  }
}
