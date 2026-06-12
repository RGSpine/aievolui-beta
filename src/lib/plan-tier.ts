export type PlanTier = "FREE" | "STARTER" | "PRO";

const TIER_RANK: Record<PlanTier, number> = {
  FREE: 0,
  STARTER: 1,
  PRO: 2,
};

export function comparePlanTiers(a: PlanTier, b: PlanTier): number {
  return TIER_RANK[a] - TIER_RANK[b];
}

export function isUpgradeTarget(current: PlanTier, card: PlanTier): boolean {
  return comparePlanTiers(card, current) > 0;
}

export function isDowngradeTarget(current: PlanTier, card: PlanTier): boolean {
  return comparePlanTiers(card, current) < 0;
}

export function isCurrentPlanTier(current: PlanTier, card: PlanTier): boolean {
  return current === card;
}
