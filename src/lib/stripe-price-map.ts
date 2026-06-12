import type { PlanTier } from "@/lib/plan-tier";

export const STRIPE_PRICE_ENV_KEYS = {
  STARTER_MONTHLY: "STRIPE_STARTER_MONTHLY_PRICE_ID",
  STARTER_ANNUAL: "STRIPE_STARTER_ANNUAL_PRICE_ID",
  PRO_MONTHLY: "STRIPE_PRO_MONTHLY_PRICE_ID",
  PRO_ANNUAL: "STRIPE_PRO_ANNUAL_PRICE_ID",
} as const;

export type PlanInterval = "MONTHLY" | "ANNUAL";

export function resolveStripePriceId(
  planType: "STARTER" | "PRO",
  interval: PlanInterval,
): string | null {
  const key =
    planType === "STARTER"
      ? interval === "MONTHLY"
        ? STRIPE_PRICE_ENV_KEYS.STARTER_MONTHLY
        : STRIPE_PRICE_ENV_KEYS.STARTER_ANNUAL
      : interval === "MONTHLY"
        ? STRIPE_PRICE_ENV_KEYS.PRO_MONTHLY
        : STRIPE_PRICE_ENV_KEYS.PRO_ANNUAL;
  return process.env[key] ?? null;
}

/** Infere plano a partir do price id Stripe (webhook / assinatura). */
export function planTierFromStripePriceId(priceId: string | null | undefined): PlanTier {
  if (!priceId) return "FREE";
  const starterIds = [
    process.env[STRIPE_PRICE_ENV_KEYS.STARTER_MONTHLY],
    process.env[STRIPE_PRICE_ENV_KEYS.STARTER_ANNUAL],
  ].filter(Boolean);
  const proIds = [
    process.env[STRIPE_PRICE_ENV_KEYS.PRO_MONTHLY],
    process.env[STRIPE_PRICE_ENV_KEYS.PRO_ANNUAL],
  ].filter(Boolean);
  if (starterIds.includes(priceId)) return "STARTER";
  if (proIds.includes(priceId)) return "PRO";
  return "FREE";
}

export function planIntervalFromStripePriceId(
  priceId: string | null | undefined,
): PlanInterval | null {
  if (!priceId) return null;
  if (
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.STARTER_ANNUAL] ||
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.PRO_ANNUAL]
  ) {
    return "ANNUAL";
  }
  if (
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.STARTER_MONTHLY] ||
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.PRO_MONTHLY]
  ) {
    return "MONTHLY";
  }
  return null;
}
