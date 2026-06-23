export type PlanTier = "FREE" | "STARTER" | "PRO" | "STARTER_CLINICA" | "PRO_CLINICA";

export type PlanSegment = "INDIVIDUAL" | "CLINICA";

export type CheckoutPlanType = "STARTER" | "PRO" | "STARTER_CLINICA" | "PRO_CLINICA";

const TIER_RANK: Record<PlanTier, number> = {
  FREE: 0,
  STARTER: 1,
  PRO: 2,
  STARTER_CLINICA: 3,
  PRO_CLINICA: 4,
};

export function planSegment(tier: PlanTier): PlanSegment {
  if (tier === "STARTER_CLINICA" || tier === "PRO_CLINICA") return "CLINICA";
  return "INDIVIDUAL";
}

export function isClinicaPlanTier(tier: PlanTier): boolean {
  return planSegment(tier) === "CLINICA";
}

export function normalizePlanTier(value: string | null | undefined): PlanTier {
  if (value === "STARTER_CLINICA" || value === "PRO_CLINICA") return value;
  if (value === "STARTER" || value === "PRO") return value;
  return "FREE";
}

export function planDisplayName(tier: PlanTier): string {
  switch (tier) {
    case "STARTER_CLINICA":
      return "Starter Clínica";
    case "PRO_CLINICA":
      return "Pro Clínica";
    case "STARTER":
      return "Starter";
    case "PRO":
      return "Pro";
    default:
      return "Free";
  }
}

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
