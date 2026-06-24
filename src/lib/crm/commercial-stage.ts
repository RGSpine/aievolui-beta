import type { CrmCommercialStage } from "@prisma/client";
import { getPlanLimits, type PlanType } from "@/lib/plan-limits";
import { isPaidPlan } from "@/lib/crm/plan-pricing-cents";
import type { CrmAccountSignals } from "@/lib/crm/types";
import { normalizePlanTier, type PlanTier } from "@/lib/plan-tier";
import type { CrmChurnRisk } from "@prisma/client";

function planTypeForLimits(plan: string): PlanType {
  const tier = normalizePlanTier(plan);
  if (tier === "STARTER_CLINICA" || tier === "PRO_CLINICA") return "PRO";
  if (tier === "STARTER" || tier === "PRO") return tier;
  return "FREE";
}

function isNearLimit(current: number, max: number, ratio = 0.8): boolean {
  if (!Number.isFinite(max)) return false;
  return current >= max * ratio;
}

export function resolveCommercialStage(
  signals: CrmAccountSignals,
  churnRisk: CrmChurnRisk,
  hasRecentChurnEvent: boolean,
): CrmCommercialStage {
  if (signals.isInfluencer) return "INFLUENCER";

  const paid = isPaidPlan(signals.plan, false);
  const tier = normalizePlanTier(signals.plan);

  if (hasRecentChurnEvent || (!paid && tier === "FREE" && hasRecentChurnEvent)) {
    return "CHURNED";
  }

  if (paid) {
    if (churnRisk === "HIGH" || churnRisk === "CRITICAL") return "AT_RISK";
    return "CUSTOMER_PAID";
  }

  const limits = getPlanLimits(planTypeForLimits(signals.plan));
  const nearEvolutionLimit = isNearLimit(signals.evolutionCount, limits.maxEvolutions);
  const nearPatientLimit = isNearLimit(signals.patientCount, limits.maxPatients);
  const heavyFreeUsage = signals.totalEvolutions >= 5 || signals.evolutionsLast30Days >= 5;

  if (nearEvolutionLimit || nearPatientLimit || heavyFreeUsage) {
    return "OPPORTUNITY";
  }

  if (signals.firstEvolutionAt && signals.patientCount >= 1) {
    return "ENGAGED";
  }

  return "TRIAL_ACTIVE";
}

export function suggestUpgradeTarget(currentPlan: PlanTier): PlanTier | null {
  const tier = normalizePlanTier(currentPlan);
  if (tier === "FREE") return "STARTER";
  if (tier === "STARTER") return "PRO";
  if (tier === "PRO") return "PRO_CLINICA";
  if (tier === "STARTER_CLINICA") return "PRO_CLINICA";
  return null;
}
