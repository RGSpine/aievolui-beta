import type { NextRequest } from "next/server";
import { apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { getPlanLimits } from "@/lib/plan-limits";
import {
  PRICING,
  basicoPlanFeatures,
  proClinicaPlanFeatures,
  proPlanFeatures,
  starterClinicaPlanFeatures,
  starterPlanFeatures,
} from "@/lib/plan-pricing-display";
import { normalizePlanTier, planDisplayName, type PlanTier } from "@/lib/plan-tier";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

const WEB_BILLING_URL = "https://www.aievolui.com.br/dashboard/planos";

type PlanCard = {
  id: PlanTier;
  name: string;
  monthly: string;
  annualPerMonth: string;
  annualTotal: string;
  features: string[];
  featured?: boolean;
};

/**
 * Catálogo informativo de planos para o app nativo.
 * Checkout Stripe continua só no browser (política das lojas).
 */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/plans");
  if (!auth.ok) return auth.response;

  const current = normalizePlanTier(auth.ctx.dbUser.plan);

  const individual: PlanCard[] = [
    {
      id: "BASICO",
      name: planDisplayName("BASICO"),
      ...PRICING.BASICO,
      features: basicoPlanFeatures(getPlanLimits("BASICO")),
    },
    {
      id: "PROFISSIONAL",
      name: planDisplayName("PROFISSIONAL"),
      ...PRICING.PROFISSIONAL,
      features: starterPlanFeatures(getPlanLimits("PROFISSIONAL")),
      featured: true,
    },
    {
      id: "PREMIUM",
      name: planDisplayName("PREMIUM"),
      ...PRICING.PREMIUM,
      features: proPlanFeatures(getPlanLimits("PREMIUM")),
    },
  ];

  const clinica: PlanCard[] = [
    {
      id: "CONSULTORIO",
      name: planDisplayName("CONSULTORIO"),
      ...PRICING.CONSULTORIO,
      features: starterClinicaPlanFeatures(getPlanLimits("PREMIUM")),
      featured: true,
    },
    {
      id: "CLINICA",
      name: planDisplayName("CLINICA"),
      ...PRICING.CLINICA,
      features: proClinicaPlanFeatures(getPlanLimits("PREMIUM")),
    },
  ];

  return apiV1Ok({
    currentPlan: current,
    currentPlanLabel: planDisplayName(current),
    hasActiveSubscription: Boolean(auth.ctx.dbUser.stripeSubscriptionId),
    billing: {
      managedOnWeb: true as const,
      subscriptionUrl: WEB_BILLING_URL,
      checkoutNote:
        "Assinatura e pagamento abrem no navegador. O app não vende compras in-app.",
    },
    segments: {
      INDIVIDUAL: individual,
      CLINICA: clinica,
    },
  });
}
