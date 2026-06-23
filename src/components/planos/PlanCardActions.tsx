"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { UpgradeButton } from "@/components/stripe/UpgradeButton";
import { DowngradeButton } from "@/components/planos/DowngradeButton";
import { ManageMySubscriptionButton } from "@/components/planos/ManageMySubscriptionButton";
import { canUseCheckoutCoupon } from "@/lib/coupon-eligibility";
import {
  isCurrentPlanTier,
  isDowngradeTarget,
  isUpgradeTarget,
  planDisplayName,
  type CheckoutPlanType,
  type PlanTier,
} from "@/lib/plan-tier";

type Props = {
  cardPlan: PlanTier;
  currentPlan: PlanTier;
  fromSignup: boolean;
  isInfluencer: boolean;
  isOwnerLifetimePro: boolean;
  hasStripeSubscription: boolean;
  currentPeriodEnd: Date | null;
  interval: "MONTHLY" | "ANNUAL";
  couponCode: string;
  couponErrorMessage: string;
  onCouponChange: (value: string) => void;
  onCouponAlreadyUsed: () => void;
};

export function PlanCardActions({
  cardPlan,
  currentPlan,
  fromSignup,
  isInfluencer,
  isOwnerLifetimePro,
  hasStripeSubscription,
  currentPeriodEnd,
  interval,
  couponCode,
  couponErrorMessage,
  onCouponChange,
  onCouponAlreadyUsed,
}: Props) {
  const isLifetimeOrPartner = isInfluencer || isOwnerLifetimePro;
  const allowsCoupon = canUseCheckoutCoupon(currentPlan, fromSignup);

  if (isCurrentPlanTier(currentPlan, cardPlan)) {
    if (cardPlan === "FREE" && fromSignup) {
      return (
        <Button variant="outline" className="w-full" asChild>
          <Link href="/dashboard">Escolher Free</Link>
        </Button>
      );
    }

    if ((cardPlan === "PRO" || cardPlan === "PRO_CLINICA") && isInfluencer) {
      return (
        <p className="py-2 text-center text-sm text-emerald-700 dark:text-emerald-400">
          Seu PRO é via parceria (Influencer).
        </p>
      );
    }

    if ((cardPlan === "PRO" || cardPlan === "PRO_CLINICA") && isOwnerLifetimePro) {
      return (
        <p className="py-2 text-center text-sm text-green-800 dark:text-green-300">
          Plano PRO vitalício — sem assinatura Stripe.
        </p>
      );
    }

    return (
      <ManageMySubscriptionButton
        currentPlan={currentPlan}
        hasStripeSubscription={hasStripeSubscription}
      />
    );
  }

  if (isUpgradeTarget(currentPlan, cardPlan)) {
    if (cardPlan === "FREE") return null;

    const planType = cardPlan as CheckoutPlanType;
    const upgradeLabel = `Upgrade para ${planDisplayName(planType)}`;

    return (
      <div className="space-y-2">
        {allowsCoupon ? (
          <>
            <input
              type="text"
              value={couponCode}
              onChange={(event) => onCouponChange(event.target.value.toUpperCase())}
              placeholder="CUPOM (OPCIONAL)"
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm uppercase tracking-wide text-slate-900 placeholder:text-slate-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {couponErrorMessage ? (
              <p className="text-xs text-rose-500 dark:text-rose-400">{couponErrorMessage}</p>
            ) : null}
          </>
        ) : null}
        <UpgradeButton
          planType={planType}
          interval={interval}
          couponCode={allowsCoupon ? couponCode : undefined}
          onCouponAlreadyUsed={onCouponAlreadyUsed}
        >
          {upgradeLabel}
        </UpgradeButton>
      </div>
    );
  }

  if (isDowngradeTarget(currentPlan, cardPlan)) {
    if (isLifetimeOrPartner) {
      return (
        <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
          Seu acesso PRO especial não usa downgrade por assinatura.
        </p>
      );
    }

    if (!hasStripeSubscription) {
      return (
        <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
          Sem assinatura Stripe ativa para alterar.
        </p>
      );
    }

    const targetPlan = cardPlan === "FREE" ? "FREE" : "STARTER";
    if (currentPlan === "STARTER" && cardPlan === "STARTER") return null;
    if (currentPlan === "STARTER_CLINICA" && cardPlan === "STARTER_CLINICA") return null;

    return (
      <div className="space-y-2">
        <DowngradeButton
          targetPlan={targetPlan}
          currentPeriodEnd={currentPeriodEnd}
        />
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Sem estorno. Benefícios atuais até o fim do período pago.
        </p>
      </div>
    );
  }

  return null;
}
