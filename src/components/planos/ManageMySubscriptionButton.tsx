"use client";

import Link from "next/link";
import { Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ManageSubscriptionButton } from "@/components/stripe/ManageSubscriptionButton";
import type { PlanTier } from "@/lib/plan-tier";

type Props = {
  currentPlan: PlanTier;
  hasStripeSubscription: boolean;
  className?: string;
};

/**
 * Plano Free → perfil (cancelar conta).
 * Planos pagos com Stripe → portal de assinatura.
 */
export function ManageMySubscriptionButton({
  currentPlan,
  hasStripeSubscription,
  className,
}: Props) {
  if (currentPlan === "FREE" || !hasStripeSubscription) {
    return (
      <Button
        variant="outline"
        className={
          className ??
          "w-full border-slate-300 bg-white font-medium text-black hover:bg-slate-100 dark:border-slate-300 dark:bg-white dark:text-black"
        }
        asChild
      >
        <Link href="/dashboard/profile">
          <Settings className="h-4 w-4" />
          Gerenciar Assinatura
        </Link>
      </Button>
    );
  }

  return <ManageSubscriptionButton className={className} />;
}
