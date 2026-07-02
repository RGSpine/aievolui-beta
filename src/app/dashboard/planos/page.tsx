"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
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
import { PlanPageHero } from "@/components/planos/PlanPageHero";
import { PlanCurrentPlanBanner } from "@/components/planos/PlanCurrentPlanBanner";
import { PlanPricingCard } from "@/components/planos/PlanPricingCard";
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
  const checkoutBasico = searchParams.get("checkout") === "basico";
  const legacyExpired = searchParams.get("legacy") === "expired";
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

  const plan: PlanTier = (result?.plan ?? "BASICO") as PlanTier;
  const [checkoutTriggered, setCheckoutTriggered] = useState(false);

  useEffect(() => {
    if (!checkoutBasico || checkoutTriggered || !result?.success) return;
    if (result.hasStripeSubscription) return;

    setCheckoutTriggered(true);
    void (async () => {
      try {
        const res = await fetch("/api/stripe/checkout", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planType: "BASICO",
            interval: isAnnual ? "ANNUAL" : "MONTHLY",
            couponCode: couponCode.trim() || undefined,
          }),
        });
        const data = (await res.json()) as { url?: string; error?: string };
        if (data.url) {
          window.location.href = data.url;
        }
      } catch {
        /* usuário pode clicar no botão manualmente */
      }
    })();
  }, [checkoutBasico, checkoutTriggered, result, isAnnual, couponCode]);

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
      .catch(() => setResult({ success: false, plan: "BASICO" }));
  }, []);
  const planInterval = result?.planInterval;
  const isInfluencer = result?.isInfluencer === true;
  const isOwnerLifetimePro = result?.isOwnerLifetimePro === true;
  const hasStripeSubscription = result?.hasStripeSubscription === true;
  const currentPeriodEnd = result?.currentPeriodEnd ?? null;
  const isLoading = result === null;
  useEffect(() => {
    if (plan !== "BASICO") {
      setSegment(planSegment(plan));
    }
  }, [plan]);

  const isClinicaView = segment === "CLINICA";
  const starterCardPlan: PlanTier = isClinicaView ? "CONSULTORIO" : "PROFISSIONAL";
  const proCardPlan: PlanTier = isClinicaView ? "CLINICA" : "PREMIUM";
  const profissionalPricing = isClinicaView ? PRICING.CONSULTORIO : PRICING.PROFISSIONAL;
  const premiumPricing = isClinicaView ? PRICING.CLINICA : PRICING.PREMIUM;
  const basicoPricing = PRICING.BASICO;
  const starterFeatures = isClinicaView
    ? starterClinicaPlanFeatures(getPlanLimits("PREMIUM"))
    : starterPlanFeatures(getPlanLimits("PROFISSIONAL"));
  const proFeatures = isClinicaView
    ? proClinicaPlanFeatures(getPlanLimits("PREMIUM"))
    : proPlanFeatures(getPlanLimits("PREMIUM"));
  const interval = isAnnual ? "ANNUAL" : "MONTHLY";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <PlanPageHero>
          <PlanBillingToggles
            segment={segment}
            isAnnual={isAnnual}
            onSegmentChange={setSegment}
            onBillingChange={setIsAnnual}
          />

          <PlanWhiteLabelHook href="/dashboard/plataforma-personalizada" className="mt-6" />
        </PlanPageHero>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {legacyExpired && (
              <Card className="mb-6 border-warning/40 bg-warning/10">
                <CardContent className="py-4 text-sm text-foreground">
                  <strong>Período gratuito encerrado.</strong> Assine o Plano Básico para continuar usando o AI.Evolui.
                  Você ainda ganha 14 dias de teste ao cadastrar o cartão.
                </CardContent>
              </Card>
            )}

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
            <PlanCurrentPlanBanner
              plan={plan}
              planInterval={planInterval ?? null}
              renewalLabel={
                currentPeriodEnd && !isInfluencer && !isOwnerLifetimePro
                  ? `Renovação em ${formatRenewalDate(currentPeriodEnd)}`
                  : null
              }
              trailing={
                isInfluencer ? (
                  <p className="text-sm font-semibold leading-relaxed text-primary">
                    Acesso PRO via parceria (Influencer). Sem cobrança e sem portal Stripe.
                  </p>
                ) : isOwnerLifetimePro ? (
                  <p className="text-sm font-semibold leading-relaxed text-primary">
                    Plano PREMIUM vitalício (dono da plataforma). Sem assinatura Stripe.
                  </p>
                ) : (
                  <ManageMySubscriptionButton
                    currentPlan={plan}
                    hasStripeSubscription={hasStripeSubscription}
                    className="w-auto shrink-0"
                  />
                )
              }
            />

            {/* Pricing cards */}
            <div className={`grid gap-6 ${isClinicaView ? "md:mx-auto md:max-w-3xl md:grid-cols-2" : "md:grid-cols-3"}`}>
              {!isClinicaView ? (
                <PlanPricingCard
                  index={0}
                  title={
                    <>
                      <Check className="h-5 w-5 text-muted-foreground" aria-hidden />
                      Básico
                    </>
                  }
                  description="Essencial para sua rotina clínica — 14 dias grátis ao assinar"
                  price={
                    <PlanPriceDisplay
                      perMonthPrice={isAnnual ? basicoPricing.annualPerMonth : basicoPricing.monthly}
                      annualTotalPrice={isAnnual ? basicoPricing.annualTotal : undefined}
                      isAnnual={isAnnual}
                      discountPercent={couponEligible ? couponDiscountPercent : null}
                    />
                  }
                  features={freePlanFeatures(getPlanLimits("BASICO"))}
                  footer={
                    <PlanCardActions
                      cardPlan="BASICO"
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
                  }
                />
              ) : null}

              <PlanPricingCard
                index={isClinicaView ? 0 : 1}
                title={
                  <>
                    <Zap className="h-5 w-5 text-primary" aria-hidden />
                    {planDisplayName(starterCardPlan)}
                  </>
                }
                description={
                  isClinicaView
                    ? "Recursos Premium completos para equipes com até 3 acessos"
                    : "Tração e engajamento na prática clínica"
                }
                price={
                  <PlanPriceDisplay
                    perMonthPrice={
                      isAnnual ? profissionalPricing.annualPerMonth : profissionalPricing.monthly
                    }
                    annualTotalPrice={isAnnual ? profissionalPricing.annualTotal : undefined}
                    isAnnual={isAnnual}
                    discountPercent={couponEligible ? couponDiscountPercent : null}
                  />
                }
                features={starterFeatures}
                footer={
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
                }
              />

              <PlanPricingCard
                index={isClinicaView ? 1 : 2}
                variant="featured"
                badge="Recomendado"
                title={
                  <>
                    <Crown className="h-5 w-5 text-primary" aria-hidden />
                    {planDisplayName(proCardPlan)}
                  </>
                }
                description={
                  isClinicaView
                    ? "Clínica em escala com até 6 acessos simultâneos"
                    : "Escala e clínica inteligente"
                }
                price={
                  <PlanPriceDisplay
                    perMonthPrice={isAnnual ? premiumPricing.annualPerMonth : premiumPricing.monthly}
                    annualTotalPrice={isAnnual ? premiumPricing.annualTotal : undefined}
                    isAnnual={isAnnual}
                    discountPercent={couponEligible ? couponDiscountPercent : null}
                    featured
                  />
                }
                features={proFeatures}
                footer={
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
                }
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
