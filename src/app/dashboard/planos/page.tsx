"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { getCurrentPlan, type GetCurrentPlanResult } from "@/app/actions/billing";
import { ManageMySubscriptionButton } from "@/components/planos/ManageMySubscriptionButton";
import { CancelSubscriptionPanel } from "@/components/stripe/CancelSubscriptionPanel";
import { PlanOfferCard } from "@/components/planos/PlanOfferCard";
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
import { OpenInSafariBanner } from "@/components/auth/OpenInSafariBanner";
import {
  hardNavigate,
  waitForAuthSession,
} from "@/lib/auth/ensure-session-client";
import { Check, Loader2, Zap, Crown } from "lucide-react";
import { toast } from "sonner";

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
  const legacyExpired = searchParams.get("legacy") === "expired";
  const couponFromQuery = (searchParams.get("coupon") ?? "").trim().toUpperCase();
  const billingUpdated = searchParams.get("billing") === "updated";
  const [result, setResult] = useState<GetCurrentPlanResult | null>(null);
  const [segment, setSegment] = useState<PlanSegment>("INDIVIDUAL");
  const [isAnnual, setIsAnnual] = useState(false);

  const plan = (result?.plan ?? null) as PlanTier | null;
  // Ejeção / "já tem plano" NÃO usa o texto de `plan`. Só Stripe (ou from=signup).
  const needsCheckout =
    fromSignup ||
    result?.needsCheckout === true ||
    (result?.success === true &&
      result.hasStripeSubscription !== true &&
      result.isInfluencer !== true &&
      result.isOwnerLifetimePro !== true);
  const couponEligible = canUseCheckoutCoupon(plan ?? "BASICO", needsCheckout);

  useEffect(() => {
    let cancelled = false;
    setResult(null);

    async function loadPlan() {
      try {
        let next = await getCurrentPlan();
        if (cancelled) return;

        if (!next.success && next.error === "Não autenticado.") {
          const recovered = await waitForAuthSession({ maxAttempts: 4, baseDelayMs: 150 });
          if (cancelled) return;
          if (recovered) {
            next = await getCurrentPlan();
            if (cancelled) return;
          }
          if (!next.success && next.error === "Não autenticado.") {
            toast.error(
              "Sessão não encontrada neste navegador. No iPhone, abra o Safari (não o WhatsApp) e faça login de novo.",
              { duration: 10000 },
            );
            hardNavigate(
              `/login?reason=session_expired&redirect=${encodeURIComponent("/dashboard/planos?from=signup")}`,
            );
            return;
          }
        }

        setResult(next);
      } catch {
        if (!cancelled) setResult({ success: false, plan: null, needsCheckout: true });
      }
    }

    void loadPlan();
    return () => {
      cancelled = true;
    };
  }, [billingUpdated]);

  async function reloadPlan() {
    try {
      const next = await getCurrentPlan();
      setResult(next);
    } catch {
      setResult({ success: false, plan: null, needsCheckout: true });
    }
  }

  const planInterval = result?.planInterval;
  const isInfluencer = result?.isInfluencer === true;
  const isOwnerLifetimePro = result?.isOwnerLifetimePro === true;
  const hasStripeSubscription = result?.hasStripeSubscription === true;
  const canCancelStripeBilling = result?.canCancelStripeBilling === true;
  const currentPeriodEnd = result?.currentPeriodEnd ?? null;
  const isLoading = result === null;

  useEffect(() => {
    if (!plan || plan === "BASICO") return;
    const id = window.setTimeout(() => {
      setSegment(planSegment(plan));
    }, 0);
    return () => window.clearTimeout(id);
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

  const sharedActions = {
    currentPlan: plan,
    fromSignup,
    needsCheckout,
    isInfluencer,
    isOwnerLifetimePro,
    hasStripeSubscription,
    currentPeriodEnd,
    interval,
    couponEligible,
  } as const;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <OpenInSafariBanner className="mb-6" onlyInApp />

        <PlanPageHero>
          <PlanBillingToggles
            segment={segment}
            isAnnual={isAnnual}
            onSegmentChange={setSegment}
            onBillingChange={setIsAnnual}
          />

          {/* White-label só para assinantes: com checkout pendente o Link
              prefetcharia /dashboard/* e reativaria o loop de redirect. */}
          {hasStripeSubscription || isInfluencer || isOwnerLifetimePro ? (
            <PlanWhiteLabelHook href="/dashboard/plataforma-personalizada" className="mt-6" />
          ) : null}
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
                  <strong>Período gratuito encerrado.</strong> Assine o Plano Básico para continuar
                  usando o AI.Evolui. Você ainda ganha 14 dias de teste ao cadastrar o cartão.
                </CardContent>
              </Card>
            )}

            {(fromSignup || needsCheckout) && (
              <Card className="mb-6 bg-primary/10 dark:bg-primary/20 border-primary/30">
                <CardContent className="py-4 text-sm text-primary">
                  <strong>Escolha seu plano para concluir o cadastro.</strong> Cupom opcional no card
                  do plano escolhido. Em seguida você informa o cartão no Stripe; só então a conta
                  fica ativa e você poderá entrar no sistema.
                </CardContent>
              </Card>
            )}

            {couponEligible && couponFromQuery ? (
              <Card className="mb-6 border-border bg-muted/40">
                <CardContent className="py-3 text-sm text-muted-foreground">
                  Cupom da URL: <strong className="text-foreground">{couponFromQuery}</strong> — digite-o
                  no campo do plano que quiser assinar.
                </CardContent>
              </Card>
            ) : null}

            {(hasStripeSubscription || isInfluencer || isOwnerLifetimePro) && plan ? (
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
                      className="w-auto max-w-full shrink-0"
                    />
                  )
                }
              />
            ) : null}

            <div
              className={`grid gap-6 ${isClinicaView ? "md:mx-auto md:max-w-3xl md:grid-cols-2" : "md:grid-cols-3"}`}
            >
              {!isClinicaView ? (
                <PlanOfferCard
                  index={0}
                  title={
                    <>
                      <Check className="h-5 w-5 text-muted-foreground" aria-hidden />
                      Básico
                    </>
                  }
                  description="Essencial para sua rotina clínica — 14 dias grátis ao assinar"
                  price={{
                    perMonthPrice: isAnnual
                      ? basicoPricing.annualPerMonth
                      : basicoPricing.monthly,
                    annualTotalPrice: isAnnual ? basicoPricing.annualTotal : undefined,
                    isAnnual,
                  }}
                  features={freePlanFeatures(getPlanLimits("BASICO"))}
                  actions={{ ...sharedActions, cardPlan: "BASICO" }}
                />
              ) : null}

              <PlanOfferCard
                index={isClinicaView ? 0 : 1}
                title={
                  <>
                    <Zap className="h-5 w-5 text-primary" aria-hidden />
                    {planDisplayName(starterCardPlan)}
                  </>
                }
                description={
                  isClinicaView
                    ? "Recursos Premium completos para equipes com até 5 acessos"
                    : "Tração e engajamento na prática clínica"
                }
                price={{
                  perMonthPrice: isAnnual
                    ? profissionalPricing.annualPerMonth
                    : profissionalPricing.monthly,
                  annualTotalPrice: isAnnual ? profissionalPricing.annualTotal : undefined,
                  isAnnual,
                }}
                features={starterFeatures}
                actions={{ ...sharedActions, cardPlan: starterCardPlan }}
              />

              <PlanOfferCard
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
                    ? "Clínica em escala com até 10 acessos simultâneos"
                    : "Escala e clínica inteligente"
                }
                price={{
                  perMonthPrice: isAnnual
                    ? premiumPricing.annualPerMonth
                    : premiumPricing.monthly,
                  annualTotalPrice: isAnnual ? premiumPricing.annualTotal : undefined,
                  isAnnual,
                  featured: true,
                }}
                features={proFeatures}
                actions={{ ...sharedActions, cardPlan: proCardPlan }}
              />
            </div>

            {canCancelStripeBilling && !isInfluencer && !isOwnerLifetimePro ? (
              <div id="cancelar-assinatura" className="mt-10 scroll-mt-24">
                <CancelSubscriptionPanel
                  hasStripeSubscription
                  currentPeriodEnd={currentPeriodEnd}
                  onCanceled={async () => {
                    await reloadPlan();
                  }}
                />
              </div>
            ) : null}

            {isOwnerLifetimePro || isInfluencer ? (
              <div id="cancelar-assinatura" className="mt-10 scroll-mt-24 space-y-2">
                <CancelSubscriptionPanel
                  hasStripeSubscription={false}
                  previewOnly
                  currentPeriodEnd={null}
                />
                <p className="text-center text-xs text-muted-foreground">
                  {isOwnerLifetimePro
                    ? "Assinantes com Stripe veem este botão ativo e o cancelamento real. Na sua conta vitalícia ele é só prévia."
                    : "Assinantes com Stripe veem este botão ativo. No acesso via parceria ele é só prévia."}
                </p>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
