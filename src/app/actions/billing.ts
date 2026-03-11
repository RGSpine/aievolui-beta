"use server";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export type PlanType = "FREE" | "STARTER" | "PRO";

export interface GetCurrentPlanResult {
  success: boolean;
  plan?: PlanType;
  planInterval?: "MONTHLY" | "ANNUAL" | null;
  currentPeriodEnd?: Date | null;
  error?: string;
}

export async function getCurrentPlan(): Promise<GetCurrentPlanResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.id) {
      return { success: false, error: "Não autenticado." };
    }

    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
      },
      select: { plan: true, planInterval: true, currentPeriodEnd: true },
    });

    if (!dbUser) {
      return { success: false, error: "Usuário não encontrado." };
    }

    const plan: PlanType =
      dbUser.plan === "PRO"
        ? "PRO"
        : dbUser.plan === "STARTER"
          ? "STARTER"
          : "FREE";
    const planInterval =
      dbUser.planInterval === "MONTHLY" || dbUser.planInterval === "ANNUAL"
        ? dbUser.planInterval
        : null;
    return {
      success: true,
      plan,
      planInterval,
      currentPeriodEnd: dbUser.currentPeriodEnd ?? null,
    };
  } catch (error) {
    console.error("[getCurrentPlan]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao carregar plano.",
    };
  }
}
