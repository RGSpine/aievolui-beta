"use client";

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
    // Sem assinatura Stripe: oferecer checkout do Básico (cadastro, cancel Stripe, legado, etc.).
    // Não depende de ?from=signup — cancel_url e nav direta para /planos não trazem esse param.
    if (cardPlan === "BASICO" && !hasStripeSubscription && !isLifetimeOrPartner) {
      return (
        <div className="space-y-2">
          {allowsCoupon ? (
            <>
              <input
                type="text"
                value={couponCode}
                onChange={(event) => onCouponChange(event.target.value.toUpperCase())}
                placeholder="CUPOM (OPCIONAL)"
                className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm uppercase tracking-wide text-foreground placeholder:text-muted-foreground"
              />
              {couponErrorMessage ? (
                <p className="text-xs text-destructive">{couponErrorMessage}</p>
              ) : null}
            </>
          ) : null}
          <UpgradeButton
            planType="BASICO"
            interval={interval}
            couponCode={allowsCoupon ? couponCode : undefined}
            onCouponAlreadyUsed={onCouponAlreadyUsed}
          >
            Assinar Básico — 14 dias grátis
          </UpgradeButton>
        </div>
      );
    }

    if ((cardPlan === "PREMIUM" || cardPlan === "CLINICA") && isInfluencer) {
      return (
        <p className="py-2 text-center text-sm text-success">
          Seu PRO é via parceria (Influencer).
        </p>
      );
    }

    if ((cardPlan === "PREMIUM" || cardPlan === "CLINICA") && isOwnerLifetimePro) {
      return (
        <p className="py-2 text-center text-sm text-success">
          Plano PREMIUM vitalício — sem assinatura Stripe.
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
              className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm uppercase tracking-wide text-foreground placeholder:text-muted-foreground"
            />
            {couponErrorMessage ? (
              <p className="text-xs text-destructive">{couponErrorMessage}</p>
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
        <p className="py-2 text-center text-xs text-muted-foreground">
          Seu acesso PRO especial não usa downgrade por assinatura.
        </p>
      );
    }

    if (!hasStripeSubscription) {
      return (
        <p className="py-2 text-center text-xs text-muted-foreground">
          Sem assinatura Stripe ativa para alterar.
        </p>
      );
    }

    const targetPlan = cardPlan === "BASICO" ? "BASICO" : "PROFISSIONAL";
    if (currentPlan === "PROFISSIONAL" && cardPlan === "PROFISSIONAL") return null;
    if (currentPlan === "CONSULTORIO" && cardPlan === "CONSULTORIO") return null;

    return (
      <div className="space-y-2">
        <DowngradeButton
          targetPlan={targetPlan}
          currentPeriodEnd={currentPeriodEnd}
        />
        <p className="text-center text-xs text-muted-foreground">
          Sem estorno. Benefícios atuais até o fim do período pago.
        </p>
      </div>
    );
  }

  return null;
}
