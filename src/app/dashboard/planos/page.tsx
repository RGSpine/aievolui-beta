"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentPlan, type GetCurrentPlanResult } from "@/app/actions/billing";
import { validateCouponForDisplay } from "@/app/actions/coupon";
import { PlanCardActions } from "@/components/planos/PlanCardActions";
import { PlanPriceDisplay } from "@/components/planos/PlanPriceDisplay";
import { ManageMySubscriptionButton } from "@/components/planos/ManageMySubscriptionButton";
import { canUseCheckoutCoupon } from "@/lib/coupon-eligibility";
import { getPlanLimits } from "@/lib/plan-limits";
import {
  planDisplayName,
  planSegment,
  type PlanSegment,
  type PlanTier,
} from "@/lib/plan-tier";
import {
  PRICING,
  freePlanFeatures,
  proClinicaPlanFeatures,
  proPlanFeatures,
  starterClinicaPlanFeatures,
  starterPlanFeatures,
} from "@/lib/plan-pricing-display";
import { PlanBillingToggles } from "@/components/planos/PlanBillingToggles";
import { PlanWhiteLabelHook } from "@/components/planos/PlanWhiteLabelHook";
import { Check, Loader2, Zap, Crown } from "lucide-react";

function formatRenewalDate(date: Date | null | undefined): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(date));
}

export default function PlanosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <PlanosContent />
    </Suspense>
  );
}

function PlanosContent() {
  const searchParams = useSearchParams();
  const fromSignup = searchParams.get("from") === "signup";
  const [result, setResult] = useState<GetCurrentPlanResult | null>(null);
  const [segment, setSegment] = useState<PlanSegment>("INDIVIDUAL");
  const [isAnnual, setIsAnnual] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [couponErrorMessage, setCouponErrorMessage] = useState("");
  const [couponDiscountPercent, setCouponDiscountPercent] = useState<number | null>(null);
  const [couponValidating, setCouponValidating] = useState(false);

  useEffect(() => {
    const couponFromQuery = (searchParams.get("coupon") ?? "").trim().toUpperCase();
    if (couponFromQuery) {
      setCouponCode(couponFromQuery);
      setCouponErrorMessage("");
    }
  }, [searchParams]);

  const plan: PlanTier = (result?.plan ?? "FREE") as PlanTier;
  const couponEligible = canUseCheckoutCoupon(plan, fromSignup);

  useEffect(() => {
    const normalized = couponCode.trim().toUpperCase();
    if (!couponEligible || !normalized) {
      setCouponDiscountPercent(null);
      if (!couponEligible) setCouponErrorMessage("");
      return;
    }

    const timer = setTimeout(() => {
      setCouponValidating(true);
      void validateCouponForDisplay(normalized)
        .then((result) => {
          if (result.success) {
            if (result.alreadyRedeemed) {
              setCouponDiscountPercent(null);
              setCouponErrorMessage("Você já usou seu cupom único.");
              return;
            }
            setCouponDiscountPercent(result.percentOff);
            setCouponErrorMessage("");
            return;
          }
          setCouponDiscountPercent(null);
          setCouponErrorMessage(result.error);
        })
        .catch(() => {
          setCouponDiscountPercent(null);
          setCouponErrorMessage("Não foi possível validar o cupom.");
        })
        .finally(() => setCouponValidating(false));
    }, 400);

    return () => clearTimeout(timer);
  }, [couponCode, couponEligible]);

  useEffect(() => {
    getCurrentPlan()
      .then(setResult)
      .catch(() => setResult({ success: false, plan: "FREE" }));
  }, []);
  const planInterval = result?.planInterval;
  const isInfluencer = result?.isInfluencer === true;
  const isOwnerLifetimePro = result?.isOwnerLifetimePro === true;
  const hasStripeSubscription = result?.hasStripeSubscription === true;
  const currentPeriodEnd = result?.currentPeriodEnd ?? null;
  const isLoading = result === null;
  useEffect(() => {
    if (plan !== "FREE") {
      setSegment(planSegment(plan));
    }
  }, [plan]);

  const isClinicaView = segment === "CLINICA";
  const starterCardPlan: PlanTier = isClinicaView ? "STARTER_CLINICA" : "STARTER";
  const proCardPlan: PlanTier = isClinicaView ? "PRO_CLINICA" : "PRO";
  const starterPricing = isClinicaView ? PRICING.STARTER_CLINICA : PRICING.STARTER;
  const proPricing = isClinicaView ? PRICING.PRO_CLINICA : PRICING.PRO;
  const starterFeatures = isClinicaView
    ? starterClinicaPlanFeatures(getPlanLimits("PRO"))
    : starterPlanFeatures(getPlanLimits("STARTER"));
  const proFeatures = isClinicaView
    ? proClinicaPlanFeatures(getPlanLimits("PRO"))
    : proPlanFeatures(getPlanLimits("PRO"));
  const interval = isAnnual ? "ANNUAL" : "MONTHLY";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Planos
          </h1>
          <p className="text-muted-foreground mb-6">
            Escolha o plano ideal para seu uso do AI.Evolui
          </p>

          <PlanBillingToggles
            segment={segment}
            isAnnual={isAnnual}
            onSegmentChange={setSegment}
            onBillingChange={setIsAnnual}
          />

          <PlanWhiteLabelHook href="/dashboard/plataforma-personalizada" className="mt-6" />
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {fromSignup && (
              <Card className="mb-6 bg-primary/10 dark:bg-primary/20 border-primary/30">
                <CardContent className="py-4 text-sm text-primary">
                  <strong>Cadastro realizado!</strong> Escolha seu plano abaixo e comece!!
                </CardContent>
              </Card>
            )}
            {couponEligible &&
            couponCode.trim() &&
            couponDiscountPercent != null &&
            !couponErrorMessage ? (
              <Card className="mb-6 border-success/30 bg-success/10 dark:border-success/35 dark:bg-success/15">
                <CardContent className="py-3 text-sm text-success">
                  Cupom <strong>{couponCode.trim().toUpperCase()}</strong> válido —{" "}
                  <strong>{couponDiscountPercent}%</strong> de desconto nos planos pagos.
                </CardContent>
              </Card>
            ) : null}
            {couponEligible && couponValidating ? (
              <p className="mb-4 text-center text-xs text-muted-foreground">
                Validando cupom na Stripe…
              </p>
            ) : null}
            <Card className="mb-8 border-border bg-card dark:bg-card">
              <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm font-medium text-muted-foreground">
                    Seu plano atual:
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-lg border border-success/40 bg-success/15 px-3 py-1.5 font-semibold text-success dark:border-success/35 dark:bg-success/20 dark:text-success">
                    {plan === "PRO" || plan === "PRO_CLINICA" ? (
                      <Crown className="h-4 w-4" />
                    ) : plan === "STARTER" || plan === "STARTER_CLINICA" ? (
                      <Zap className="h-4 w-4" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    {planDisplayName(plan)}
                    {planInterval && (
                      <span className="text-xs font-normal opacity-90">
                        ({planInterval === "ANNUAL" ? "Anual" : "Mensal"})
                      </span>
                    )}
                  </span>
                  {currentPeriodEnd && !isInfluencer && !isOwnerLifetimePro && (
                    <span className="text-sm text-muted-foreground">
                      Renovação em {formatRenewalDate(currentPeriodEnd)}
                    </span>
                  )}
                </div>
                {isInfluencer ? (
                  <p className="max-w-xs text-right text-sm font-medium text-success dark:text-success sm:max-w-md">
                    Acesso PRO via parceria (Influencer). Sem cobrança e sem portal Stripe.
                  </p>
                ) : isOwnerLifetimePro ? (
                  <p className="max-w-xs text-right text-sm font-medium text-success dark:text-success sm:max-w-md">
                    Plano PRO vitalício (dono da plataforma). Sem assinatura Stripe.
                  </p>
                ) : (
                  <ManageMySubscriptionButton
                    currentPlan={plan}
                    hasStripeSubscription={hasStripeSubscription}
                    className="w-auto shrink-0"
                  />
                )}
              </CardContent>
            </Card>

            {/* Pricing cards */}
            <div className={`grid gap-6 ${isClinicaView ? "md:grid-cols-2 md:max-w-3xl md:mx-auto" : "md:grid-cols-3"}`}>
              {!isClinicaView ? (
              <Card className="bg-card border-border flex flex-col">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Check className="w-5 h-5 text-muted-foreground" />
                    Free
                  </CardTitle>
                  <CardDescription className="text-muted-foreground">
                    Para experimentar e conhecer o AI.Evolui
                  </CardDescription>
                  <div className="mt-4">
                    <span className="text-3xl font-bold text-foreground">
                      R$ 0
                    </span>
                    <span className="text-muted-foreground text-sm ml-1">/mês</span>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <ul className="space-y-3 text-muted-foreground mb-6">
                    {freePlanFeatures(getPlanLimits("FREE")).map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm">
                        <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-4">
                    <PlanCardActions
                      cardPlan="FREE"
                      currentPlan={plan}
                      fromSignup={fromSignup}
                      isInfluencer={isInfluencer}
                      isOwnerLifetimePro={isOwnerLifetimePro}
                      hasStripeSubscription={hasStripeSubscription}
                      currentPeriodEnd={currentPeriodEnd}
                      interval={interval}
                      couponCode={couponCode}
                      couponErrorMessage={couponErrorMessage}
                      onCouponChange={setCouponCode}
                      onCouponAlreadyUsed={() =>
                        setCouponErrorMessage("Você já usou seu cupom único.")
                      }
                    />
                  </div>
                </CardContent>
              </Card>
              ) : null}

              {/* STARTER / STARTER CLÍNICA */}
              <Card className="bg-card border-border flex flex-col">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Zap className="w-5 h-5 text-success dark:text-success" />
                    {planDisplayName(starterCardPlan)}
                  </CardTitle>
                  <CardDescription className="text-muted-foreground">
                    {isClinicaView
                      ? "Recursos Pro completos para equipes com até 3 acessos"
                      : "Tração e engajamento na prática clínica"}
                  </CardDescription>
                  <PlanPriceDisplay
                    perMonthPrice={
                      isAnnual ? starterPricing.annualPerMonth : starterPricing.monthly
                    }
                    annualTotalPrice={isAnnual ? starterPricing.annualTotal : undefined}
                    isAnnual={isAnnual}
                    discountPercent={couponEligible ? couponDiscountPercent : null}
                  />
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <ul className="space-y-3 text-muted-foreground mb-6">
                    {starterFeatures.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm">
                        <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-4">
                    <PlanCardActions
                      cardPlan={starterCardPlan}
                      currentPlan={plan}
                      fromSignup={fromSignup}
                      isInfluencer={isInfluencer}
                      isOwnerLifetimePro={isOwnerLifetimePro}
                      hasStripeSubscription={hasStripeSubscription}
                      currentPeriodEnd={currentPeriodEnd}
                      interval={interval}
                      couponCode={couponCode}
                      couponErrorMessage={couponErrorMessage}
                      onCouponChange={setCouponCode}
                      onCouponAlreadyUsed={() =>
                        setCouponErrorMessage("Você já usou seu cupom único.")
                      }
                    />
                  </div>
                </CardContent>
              </Card>

              {/* PRO / PRO CLÍNICA - Destaque */}
              <Card className="bg-card border-2 border-success dark:border-success flex flex-col shadow-lg shadow-success/15 relative">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-success text-xs font-bold px-3 py-1 rounded-full">
                  Recomendado
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Crown className="w-5 h-5 text-success dark:text-success" />
                    {planDisplayName(proCardPlan)}
                  </CardTitle>
                  <CardDescription className="text-muted-foreground">
                    {isClinicaView
                      ? "Clínica em escala com até 6 acessos simultâneos"
                      : "Escala e clínica inteligente"}
                  </CardDescription>
                  <PlanPriceDisplay
                    perMonthPrice={isAnnual ? proPricing.annualPerMonth : proPricing.monthly}
                    annualTotalPrice={isAnnual ? proPricing.annualTotal : undefined}
                    isAnnual={isAnnual}
                    discountPercent={couponEligible ? couponDiscountPercent : null}
                  />
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <ul className="space-y-3 text-muted-foreground mb-6">
                    {proFeatures.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm">
                        <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-4">
                    <PlanCardActions
                      cardPlan={proCardPlan}
                      currentPlan={plan}
                      fromSignup={fromSignup}
                      isInfluencer={isInfluencer}
                      isOwnerLifetimePro={isOwnerLifetimePro}
                      hasStripeSubscription={hasStripeSubscription}
                      currentPeriodEnd={currentPeriodEnd}
                      interval={interval}
                      couponCode={couponCode}
                      couponErrorMessage={couponErrorMessage}
                      onCouponChange={setCouponCode}
                      onCouponAlreadyUsed={() =>
                        setCouponErrorMessage("Você já usou seu cupom único.")
                      }
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
