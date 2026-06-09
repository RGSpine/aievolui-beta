import type { AuthenticatedContext } from "@/lib/auth/session-user";
import { getPlanLimitsForContext } from "@/lib/auth/session-user";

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

export function buildApiUserProfile(ctx: AuthenticatedContext): ApiUserProfilePayload {
  const { dbUser, effectivePlan } = ctx;
  const limits = getPlanLimitsForContext(ctx);

  return {
    id: dbUser.id,
    name: dbUser.name,
    email: ctx.email,
    phone: dbUser.phone,
    profession: dbUser.profession,
    councilType: dbUser.councilType,
    councilNumber: dbUser.councilNumber,
    officeAddress: dbUser.officeAddress,
    clinicLogoUrl: dbUser.clinicLogoUrl,
    plan: {
      stored: dbUser.plan,
      effective: effectivePlan,
      limits,
    },
    billing: {
      managedOnWeb: true,
      subscriptionUrl: WEB_BILLING_URL,
      hasActiveSubscription: Boolean(dbUser.stripeSubscriptionId),
      currentPeriodEnd: dbUser.currentPeriodEnd?.toISOString() ?? null,
    },
  };
}
