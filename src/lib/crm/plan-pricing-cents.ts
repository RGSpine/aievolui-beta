import { normalizePlanTier, type PlanTier } from "@/lib/plan-tier";

/** MRR estimado em centavos (BRL) por plano e intervalo. */
const MONTHLY_CENTS: Record<Exclude<PlanTier, "FREE">, number> = {
  STARTER: 4990,
  PRO: 8790,
  STARTER_CLINICA: 15980,
  PRO_CLINICA: 27370,
};

export function monthlyRevenueCentsForPlan(
  plan: string | null | undefined,
  planInterval: string | null | undefined,
): number {
  const tier = normalizePlanTier(plan);
  if (tier === "FREE") return 0;
  const monthly = MONTHLY_CENTS[tier];
  if (planInterval === "ANNUAL") {
    return Math.round(monthly * 0.8);
  }
  return monthly;
}

/** Tem assinatura paga ou benefício Pro (inclui influencer). */
export function isPaidPlan(plan: string | null | undefined, isInfluencer: boolean): boolean {
  if (isInfluencer) return true;
  return normalizePlanTier(plan) !== "FREE";
}

/** Gera receita direta (Stripe). Influencers têm Pro gratuito — não entram aqui. */
export function generatesDirectRevenue(
  plan: string | null | undefined,
  isInfluencer: boolean,
): boolean {
  if (isInfluencer) return false;
  return normalizePlanTier(plan) !== "FREE";
}

export function formatLtvLabel(ltvCents: number, isInfluencer: boolean): string {
  if (isInfluencer) return "Parceria";
  return formatCentsBrl(ltvCents);
}

export function formatCentsBrl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
