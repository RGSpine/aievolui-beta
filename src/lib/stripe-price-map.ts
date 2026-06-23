import type { CheckoutPlanType, PlanTier } from "@/lib/plan-tier";
import { normalizePlanTier } from "@/lib/plan-tier";

export const STRIPE_PRICE_ENV_KEYS = {
  STARTER_MONTHLY: "STRIPE_STARTER_MONTHLY_PRICE_ID",
  STARTER_ANNUAL: "STRIPE_STARTER_ANNUAL_PRICE_ID",
  PRO_MONTHLY: "STRIPE_PRO_MONTHLY_PRICE_ID",
  PRO_ANNUAL: "STRIPE_PRO_ANNUAL_PRICE_ID",
  STARTER_CLINICA_MONTHLY: "STRIPE_STARTER_CLINICA_MONTHLY_PRICE_ID",
  STARTER_CLINICA_ANNUAL: "STRIPE_STARTER_CLINICA_ANNUAL_PRICE_ID",
  PRO_CLINICA_MONTHLY: "STRIPE_PRO_CLINICA_MONTHLY_PRICE_ID",
  PRO_CLINICA_ANNUAL: "STRIPE_PRO_CLINICA_ANNUAL_PRICE_ID",
} as const;

export type PlanInterval = "MONTHLY" | "ANNUAL";

const CHECKOUT_PRICE_KEY: Record<CheckoutPlanType, Record<PlanInterval, keyof typeof STRIPE_PRICE_ENV_KEYS>> = {
  STARTER: {
    MONTHLY: "STARTER_MONTHLY",
    ANNUAL: "STARTER_ANNUAL",
  },
  PRO: {
    MONTHLY: "PRO_MONTHLY",
    ANNUAL: "PRO_ANNUAL",
  },
  STARTER_CLINICA: {
    MONTHLY: "STARTER_CLINICA_MONTHLY",
    ANNUAL: "STARTER_CLINICA_ANNUAL",
  },
  PRO_CLINICA: {
    MONTHLY: "PRO_CLINICA_MONTHLY",
    ANNUAL: "PRO_CLINICA_ANNUAL",
  },
};

export function resolveStripePriceId(
  planType: CheckoutPlanType,
  interval: PlanInterval,
): string | null {
  const envKey = STRIPE_PRICE_ENV_KEYS[CHECKOUT_PRICE_KEY[planType][interval]];
  return process.env[envKey] ?? null;
}

function allConfiguredPriceIds(): { id: string; tier: PlanTier }[] {
  const pairs: { key: keyof typeof STRIPE_PRICE_ENV_KEYS; tier: PlanTier }[] = [
    { key: "STARTER_MONTHLY", tier: "STARTER" },
    { key: "STARTER_ANNUAL", tier: "STARTER" },
    { key: "PRO_MONTHLY", tier: "PRO" },
    { key: "PRO_ANNUAL", tier: "PRO" },
    { key: "STARTER_CLINICA_MONTHLY", tier: "STARTER_CLINICA" },
    { key: "STARTER_CLINICA_ANNUAL", tier: "STARTER_CLINICA" },
    { key: "PRO_CLINICA_MONTHLY", tier: "PRO_CLINICA" },
    { key: "PRO_CLINICA_ANNUAL", tier: "PRO_CLINICA" },
  ];
  return pairs
    .map(({ key, tier }) => {
      const id = process.env[STRIPE_PRICE_ENV_KEYS[key]];
      return id ? { id, tier } : null;
    })
    .filter((item): item is { id: string; tier: PlanTier } => item != null);
}

/** Infere plano a partir do price id Stripe (webhook / assinatura). */
export function planTierFromStripePriceId(priceId: string | null | undefined): PlanTier {
  if (!priceId) return "FREE";
  const match = allConfiguredPriceIds().find((item) => item.id === priceId);
  return match?.tier ?? "FREE";
}

export function planIntervalFromStripePriceId(
  priceId: string | null | undefined,
): PlanInterval | null {
  if (!priceId) return null;
  if (
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.STARTER_ANNUAL] ||
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.PRO_ANNUAL] ||
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.STARTER_CLINICA_ANNUAL] ||
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.PRO_CLINICA_ANNUAL]
  ) {
    return "ANNUAL";
  }
  if (
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.STARTER_MONTHLY] ||
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.PRO_MONTHLY] ||
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.STARTER_CLINICA_MONTHLY] ||
    priceId === process.env[STRIPE_PRICE_ENV_KEYS.PRO_CLINICA_MONTHLY]
  ) {
    return "MONTHLY";
  }
  return null;
}

export function checkoutPlanTypeFromStoredPlan(plan: string | null | undefined): CheckoutPlanType | null {
  const tier = normalizePlanTier(plan);
  if (tier === "FREE") return null;
  return tier;
}
