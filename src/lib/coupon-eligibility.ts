import type { PlanTier } from "@/lib/plan-tier";

/**
 * Cupom só no cadastro (escolha do plano) ou no primeiro upgrade saindo do Free.
 * Starter→Pro, downgrades e re-assinaturas não usam cupom.
 */
export function canUseCheckoutCoupon(
  currentPlan: PlanTier,
  fromSignup = false,
): boolean {
  if (currentPlan === "STARTER" || currentPlan === "PRO" || currentPlan === "STARTER_CLINICA" || currentPlan === "PRO_CLINICA") return false;
  return currentPlan === "FREE" || fromSignup;
}
