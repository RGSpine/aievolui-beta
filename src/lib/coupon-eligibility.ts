import type { PlanTier } from "@/lib/plan-tier";

/**
 * Cupom só no cadastro (escolha do plano) ou no primeiro upgrade saindo do Free/PENDING.
 * Starter→Pro, downgrades e re-assinaturas não usam cupom.
 */
export function canUseCheckoutCoupon(
  currentPlan: PlanTier,
  fromSignup = false,
): boolean {
  if (fromSignup) return true;
  if (currentPlan === "PROFISSIONAL" || currentPlan === "PREMIUM" || currentPlan === "CONSULTORIO" || currentPlan === "CLINICA") return false;
  return currentPlan === "BASICO";
}
