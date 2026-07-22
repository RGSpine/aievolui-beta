/** Tiers persistidos em `User.plan` e metadata Stripe. */
export type PlanTier =
  | "BASICO"
  | "PROFISSIONAL"
  | "PREMIUM"
  | "CONSULTORIO"
  | "CLINICA";

export type PlanSegment = "INDIVIDUAL" | "CLINICA";

/** Planos pagos disponíveis no checkout Stripe. */
export type CheckoutPlanType =
  | "BASICO"
  | "PROFISSIONAL"
  | "PREMIUM"
  | "CONSULTORIO"
  | "CLINICA";

const TIER_RANK: Record<PlanTier, number> = {
  BASICO: 0,
  PROFISSIONAL: 1,
  PREMIUM: 2,
  CONSULTORIO: 3,
  CLINICA: 4,
};

/** Mapeia valores legados (pré-refatoração de nomenclatura). */
const LEGACY_TIER_MAP: Record<string, PlanTier> = {
  FREE: "BASICO",
  STARTER: "PROFISSIONAL",
  PRO: "PREMIUM",
  STARTER_CLINICA: "CONSULTORIO",
  PRO_CLINICA: "CLINICA",
};

export function planSegment(tier: PlanTier): PlanSegment {
  if (tier === "CONSULTORIO" || tier === "CLINICA") return "CLINICA";
  return "INDIVIDUAL";
}

export function isClinicaPlanTier(tier: PlanTier): boolean {
  return planSegment(tier) === "CLINICA";
}

export function normalizePlanTier(value: string | null | undefined): PlanTier {
  if (!value) return "BASICO";
  const trimmed = value.trim();
  const upper = trimmed.toUpperCase();
  // PENDING = pré-pagamento — NÃO é Básico ativo. Callers devem usar
  // needsBasicoCheckout / isPendingCheckoutPlan antes de normalizar.
  if (upper === "PENDING") return "BASICO";
  if (upper in LEGACY_TIER_MAP) return LEGACY_TIER_MAP[upper]!;
  if (
    upper === "BASICO" ||
    upper === "PROFISSIONAL" ||
    upper === "PREMIUM" ||
    upper === "CONSULTORIO" ||
    upper === "CLINICA"
  ) {
    return upper as PlanTier;
  }
  return "BASICO";
}

export function planDisplayName(tier: PlanTier | string | null | undefined): string {
  const raw = (tier ?? "").trim().toUpperCase();
  if (raw === "PENDING") return "Aguardando pagamento";
  switch (normalizePlanTier(tier)) {
    case "CONSULTORIO":
      return "Consultório";
    case "CLINICA":
      return "Clínica";
    case "PROFISSIONAL":
      return "Profissional";
    case "PREMIUM":
      return "Premium";
    default:
      return "Básico";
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
