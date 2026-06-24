import type { CrmChurnRisk } from "@prisma/client";
import { getPlanLimits, type PlanType } from "@/lib/plan-limits";
import {
  generatesDirectRevenue,
  isPaidPlan,
  monthlyRevenueCentsForPlan,
} from "@/lib/crm/plan-pricing-cents";
import type { CrmAccountSignals, CrmFeaturesActivated, CrmHealthBreakdown } from "@/lib/crm/types";
import { normalizePlanTier } from "@/lib/plan-tier";

function countActivatedFeatures(features: CrmFeaturesActivated): number {
  return Object.values(features).filter(Boolean).length;
}

export function computeHealthBreakdown(signals: CrmAccountSignals): CrmHealthBreakdown {
  let recency = 0;
  const days = signals.daysSinceActive;
  if (days === null) {
    recency = 0;
  } else if (days <= 3) {
    recency = 40;
  } else if (days <= 7) {
    recency = 30;
  } else if (days <= 14) {
    recency = 20;
  } else if (days <= 30) {
    recency = 10;
  }

  let frequency = 0;
  const evo30 = signals.evolutionsLast30Days;
  if (evo30 >= 10) frequency = 25;
  else if (evo30 >= 5) frequency = 20;
  else if (evo30 >= 2) frequency = 12;
  else if (evo30 >= 1) frequency = 6;

  const activated = countActivatedFeatures(signals.features);
  const breadth = Math.round((activated / 7) * 20);

  let planFit = 0;
  const paid = generatesDirectRevenue(signals.plan, signals.isInfluencer);
  const hasProAccess = isPaidPlan(signals.plan, signals.isInfluencer);
  const planTier = normalizePlanTier(signals.plan) as PlanType;
  const limits = getPlanLimits(planTier === "STARTER_CLINICA" || planTier === "PRO_CLINICA" ? "PRO" : planTier);

  if (paid && signals.evolutionsLast30Days >= 2) {
    planFit = 15;
  } else if (!hasProAccess && signals.evolutionsLast30Days >= 3) {
    planFit = 10;
  } else if (paid && signals.evolutionsLast30Days === 0) {
    planFit = 0;
  } else if (!hasProAccess && signals.patientCount >= 1) {
    planFit = 8;
  }

  void limits;

  const total = Math.min(100, recency + frequency + breadth + planFit);
  return { recency, frequency, breadth, planFit, total };
}

export function computeChurnRisk(signals: CrmAccountSignals, healthScore: number): CrmChurnRisk {
  const paid = generatesDirectRevenue(signals.plan, signals.isInfluencer);
  const days = signals.daysSinceActive ?? 999;
  const daysSinceSignup = signals.daysSinceSignup;

  const renewalSoon =
    signals.currentPeriodEnd != null &&
    signals.currentPeriodEnd.getTime() - Date.now() <= 7 * 24 * 60 * 60 * 1000 &&
    signals.currentPeriodEnd.getTime() > Date.now();

  if (paid && days >= 14) return "CRITICAL";
  if (paid && days >= 7) return "HIGH";
  if (renewalSoon && healthScore < 50) return "HIGH";
  if (paid && healthScore < 35) return "HIGH";
  if (!paid && daysSinceSignup > 21 && days >= 14) return "MEDIUM";
  if (!paid && daysSinceSignup > 7 && signals.totalEvolutions === 0) return "MEDIUM";
  if (healthScore < 25) return "MEDIUM";
  return "LOW";
}

export function estimateLtvCents(signals: CrmAccountSignals, paidSinceAt: Date | null): number {
  if (!generatesDirectRevenue(signals.plan, signals.isInfluencer)) {
    return 0;
  }
  const mrr = monthlyRevenueCentsForPlan(signals.plan, signals.planInterval);
  if (mrr === 0) return 0;

  const start = paidSinceAt ?? signals.createdAt;
  const monthsActive = Math.max(
    1,
    Math.ceil((Date.now() - start.getTime()) / (30 * 24 * 60 * 60 * 1000)),
  );
  return mrr * monthsActive;
}
