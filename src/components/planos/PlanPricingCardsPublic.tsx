"use client";

import Link from "next/link";
import { Check, Crown, Zap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { PlanSegment } from "@/lib/plan-tier";
import {
  PRICING,
  freePlanFeatures,
  getPlanLimits,
  proClinicaPlanFeatures,
  proPlanFeatures,
  starterClinicaPlanFeatures,
  starterPlanFeatures,
} from "@/lib/plan-pricing-display";

export const PLAN_PRIMARY_CTA_CLASS =
  "flex h-auto min-h-12 w-full items-center justify-center whitespace-normal bg-primary px-4 py-5 text-center text-base font-semibold leading-snug text-primary-foreground shadow-[var(--shadow-elevation-3)] transition-all hover:scale-105 hover:bg-primary/90 hover:shadow-[var(--shadow-elevation-3)] sm:px-8 sm:py-6 sm:text-lg";

/** CTA principal no topo da página pública de planos — destaque acima dos cards. */
export const PLAN_SIGNUP_HERO_CTA_CLASS =
  "h-auto min-h-14 w-full whitespace-normal bg-primary px-6 py-5 text-3xl font-semibold leading-tight text-primary-foreground shadow-[var(--shadow-elevation-3)] transition-all hover:scale-105 hover:bg-primary/90 hover:shadow-[var(--shadow-elevation-3)] sm:px-8 sm:py-6 sm:text-3xl";

type Props = {
  segment: PlanSegment;
  isAnnual: boolean;
};

function PriceBlock({
  monthly,
  annualPerMonth,
  annualTotal,
  isAnnual,
}: {
  monthly: string;
  annualPerMonth: string;
  annualTotal: string;
  isAnnual: boolean;
}) {
  if (isAnnual) {
    return (
      <>
        <span className="text-3xl font-bold text-foreground">
          R$ {annualPerMonth}
        </span>
        <span className="ml-1 text-sm text-muted-foreground">/mês</span>
        <p className="mt-1 text-xs text-muted-foreground">
          Cobrado anualmente: R$ {annualTotal}
        </p>
      </>
    );
  }

  return (
    <>
      <span className="text-3xl font-bold text-foreground">R$ {monthly}</span>
      <span className="ml-1 text-sm text-muted-foreground">/mês</span>
    </>
  );
}

export function PlanPricingCardsPublic({ segment, isAnnual }: Props) {
  const isClinica = segment === "CLINICA";
  const profissionalPricing = isClinica ? PRICING.CONSULTORIO : PRICING.PROFISSIONAL;
  const premiumPricing = isClinica ? PRICING.CLINICA : PRICING.PREMIUM;
  const profissionalTitle = isClinica ? "Consultório" : "Profissional";
  const premiumTitle = isClinica ? "Clínica" : "Premium";
  const starterFeatures = isClinica
    ? starterClinicaPlanFeatures(getPlanLimits("PREMIUM"))
    : starterPlanFeatures(getPlanLimits("PROFISSIONAL"));
  const proFeatures = isClinica
    ? proClinicaPlanFeatures(getPlanLimits("PREMIUM"))
    : proPlanFeatures(getPlanLimits("PREMIUM"));

  return (
    <div className={`grid gap-6 ${isClinica ? "md:grid-cols-2 md:max-w-3xl md:mx-auto" : "md:grid-cols-3"}`}>
      {!isClinica ? (
      <Card className="flex flex-col border-border bg-white dark:border-border dark:bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground">
            <Check className="h-5 w-5 text-muted-foreground" />
            Básico
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Essencial para sua rotina — 14 dias grátis ao assinar
          </CardDescription>
          <div className="mt-4">
            <PriceBlock
              monthly={PRICING.BASICO.monthly}
              annualPerMonth={PRICING.BASICO.annualPerMonth}
              annualTotal={PRICING.BASICO.annualTotal}
              isAnnual={isAnnual}
            />
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <ul className="mb-6 space-y-3 text-muted-foreground">
            {freePlanFeatures(getPlanLimits("BASICO")).map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{f}</span>
              </li>
            ))}
            <li className="flex items-start gap-2 text-sm">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <span>1 acesso simultâneo por conta</span>
            </li>
          </ul>
          <div className="mt-auto pt-4">
            <Button className={PLAN_PRIMARY_CTA_CLASS} asChild>
              <Link href="/register">Começar grátis</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
      ) : null}

      <Card className="flex flex-col border-border bg-white dark:border-border dark:bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground">
            <Zap className="h-5 w-5 text-success" />
            {profissionalTitle}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {isClinica
              ? "Recursos Premium completos para equipes com até 3 acessos"
              : "Tração e engajamento na prática clínica"}
          </CardDescription>
          <div className="mt-4">
            <PriceBlock
              monthly={profissionalPricing.monthly}
              annualPerMonth={profissionalPricing.annualPerMonth}
              annualTotal={profissionalPricing.annualTotal}
              isAnnual={isAnnual}
            />
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <ul className="mb-6 space-y-3 text-muted-foreground">
            {starterFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{f}</span>
              </li>
            ))}
            {!isClinica ? (
              <li className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>1 acesso simultâneo por conta</span>
              </li>
            ) : null}
          </ul>
          <div className="mt-auto pt-4">
            <Button className={PLAN_PRIMARY_CTA_CLASS} asChild>
              <Link href="/register">Cadastre-se para assinar</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="relative flex flex-col border-2 border-success bg-card shadow-[var(--shadow-elevation-2)] shadow-success/15">
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-success px-3 py-1 text-xs font-bold text-success-foreground">
          Recomendado
        </div>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground">
            <Crown className="h-5 w-5 text-success" />
            {premiumTitle}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {isClinica ? "Clínica em escala com até 6 acessos simultâneos" : "Escala e clínica inteligente"}
          </CardDescription>
          <div className="mt-4">
            <PriceBlock
              monthly={premiumPricing.monthly}
              annualPerMonth={premiumPricing.annualPerMonth}
              annualTotal={premiumPricing.annualTotal}
              isAnnual={isAnnual}
            />
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <ul className="mb-6 space-y-3 text-muted-foreground">
            {proFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{f}</span>
              </li>
            ))}
            {!isClinica ? (
              <li className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>1 acesso simultâneo por conta</span>
              </li>
            ) : null}
          </ul>
          <div className="mt-auto pt-4">
            <Button className={PLAN_PRIMARY_CTA_CLASS} asChild>
              <Link href="/register">Cadastre-se para assinar</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
