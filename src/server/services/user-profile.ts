import type { AuthenticatedContext } from "@/lib/auth/session-user";
import { getPlanLimitsForContext } from "@/lib/auth/session-user";
import { prisma } from "@/lib/prisma";
import { effectiveMonthlyEvolutionCount } from "@/lib/plan-usage-banner";

const WEB_BILLING_URL = "https://www.aievolui.com.br/dashboard/planos";

export type ApiUserProfilePayload = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  profession: string | null;
  councilType: string | null;
  councilNumber: string | null;
  officeAddress: string | null;
  clinicLogoUrl: string | null;
  plan: {
    stored: string;
    effective: string;
    limits: ReturnType<typeof getPlanLimitsForContext>;
  };
  usage: {
    evolutionsUsedThisMonth: number;
    evolutionsLimit: number;
    patientsUsed: number;
    patientsLimit: number;
  };
  /**
   * Assinatura gerenciada apenas na web (política App Store / Play Store).
   * Apps nativos reconhecem o plano; não vendem in-app.
   */
  billing: {
    managedOnWeb: true;
    subscriptionUrl: string;
    hasActiveSubscription: boolean;
    currentPeriodEnd: string | null;
  };
};

export async function buildApiUserProfile(
  ctx: AuthenticatedContext,
): Promise<ApiUserProfilePayload> {
  const limits = getPlanLimitsForContext(ctx);
  const usageRow = await prisma.user.findUnique({
    where: { id: ctx.dbUser.id },
    select: {
      evolutionCount: true,
      evolutionCountResetAt: true,
      patientCount: true,
    },
  });

  const evolutionsUsedThisMonth = effectiveMonthlyEvolutionCount(
    usageRow?.evolutionCount ?? 0,
    usageRow?.evolutionCountResetAt ?? null,
  );

  return {
    id: ctx.dbUser.id,
    name: ctx.dbUser.name,
    email: ctx.email,
    phone: ctx.dbUser.phone,
    profession: ctx.dbUser.profession,
    councilType: ctx.dbUser.councilType,
    councilNumber: ctx.dbUser.councilNumber,
    officeAddress: ctx.dbUser.officeAddress,
    clinicLogoUrl: ctx.dbUser.clinicLogoUrl,
    plan: {
      stored: ctx.dbUser.plan,
      effective: ctx.effectivePlan,
      limits,
    },
    usage: {
      evolutionsUsedThisMonth,
      evolutionsLimit: limits.maxEvolutions,
      patientsUsed: usageRow?.patientCount ?? 0,
      patientsLimit: limits.maxPatients,
    },
    billing: {
      managedOnWeb: true,
      subscriptionUrl: WEB_BILLING_URL,
      hasActiveSubscription: Boolean(ctx.dbUser.stripeSubscriptionId),
      currentPeriodEnd: ctx.dbUser.currentPeriodEnd?.toISOString() ?? null,
    },
  };
}
