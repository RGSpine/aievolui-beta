"use server";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  getPlanLimits,
  isPlatformOwnerEmail,
  resolveSessionEmail,
  type PlanLimits,
} from "@/lib/plan-limits";

export type PlanType = "FREE" | "STARTER" | "PRO";

export interface GetCurrentPlanResult {
  success: boolean;
  plan?: PlanType;
  planInterval?: "MONTHLY" | "ANNUAL" | null;
  currentPeriodEnd?: Date | null;
  /** PRO via parceria; sem assinatura Stripe */
  isInfluencer?: boolean;
  /** Dono da plataforma (ADMIN_EMAIL): PRO sem Stripe, sem cobrança */
  isOwnerLifetimePro?: boolean;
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
      select: {
        plan: true,
        planInterval: true,
        currentPeriodEnd: true,
        isInfluencer: true,
        email: true,
      },
    });

    if (!dbUser) {
      return { success: false, error: "Usuário não encontrado." };
    }

    const sessionEmail = resolveSessionEmail(authUser.email, dbUser.email);
    if (isPlatformOwnerEmail(sessionEmail)) {
      return {
        success: true,
        plan: "PRO",
        planInterval: null,
        currentPeriodEnd: null,
        isInfluencer: false,
        isOwnerLifetimePro: true,
      };
    }

    if (dbUser.isInfluencer) {
      return {
        success: true,
        plan: "PRO",
        planInterval: null,
        currentPeriodEnd: null,
        isInfluencer: true,
      };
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
      isInfluencer: false,
    };
  } catch (error) {
    console.error("[getCurrentPlan]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao carregar plano.",
    };
  }
}

export interface GetMyPlanLimitsResult {
  success: boolean;
  limits?: PlanLimits;
  plan?: PlanType;
  error?: string;
}

export async function getMyPlanLimits(): Promise<GetMyPlanLimitsResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !authUser?.id) {
      return { success: false, error: "Não autenticado." };
    }
    const dbUser = await prisma.user.findFirst({
      where: { OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }] },
      select: { plan: true, email: true, isInfluencer: true },
    });
    if (!dbUser) {
      return { success: false, error: "Usuário não encontrado." };
    }
    const sessionEmail = resolveSessionEmail(authUser.email, dbUser.email);
    const plan: PlanType = isPlatformOwnerEmail(sessionEmail)
      ? "PRO"
      : dbUser.isInfluencer
        ? "PRO"
        : dbUser.plan === "PRO"
          ? "PRO"
          : dbUser.plan === "STARTER"
            ? "STARTER"
            : "FREE";
    const limits = getPlanLimits(dbUser.plan, dbUser.email, dbUser.isInfluencer);
    return { success: true, limits, plan };
  } catch (error) {
    console.error("[getMyPlanLimits]", error);
    return { success: false, error: "Erro ao carregar limites." };
  }
}
