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
  "flex h-auto min-h-12 w-full items-center justify-center whitespace-normal bg-blue-600 px-4 py-5 text-center text-base font-semibold leading-snug text-white shadow-xl transition-all hover:scale-105 hover:bg-blue-700 hover:shadow-2xl sm:px-8 sm:py-6 sm:text-lg";

/** CTA principal no topo da página pública de planos — destaque acima dos cards. */
export const PLAN_SIGNUP_HERO_CTA_CLASS =
  "h-auto min-h-14 w-full whitespace-normal bg-blue-600 px-6 py-5 text-3xl font-semibold leading-tight text-white shadow-xl transition-all hover:scale-105 hover:bg-blue-700 hover:shadow-2xl sm:px-8 sm:py-6 sm:text-3xl";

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
        <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
          R$ {annualPerMonth}
        </span>
        <span className="ml-1 text-sm text-slate-500 dark:text-slate-400">/mês</span>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Cobrado anualmente: R$ {annualTotal}
        </p>
      </>
    );
  }

  return (
    <>
      <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">R$ {monthly}</span>
      <span className="ml-1 text-sm text-slate-500 dark:text-slate-400">/mês</span>
    </>
  );
}

export function PlanPricingCardsPublic({ segment, isAnnual }: Props) {
  const isClinica = segment === "CLINICA";
  const starterPricing = isClinica ? PRICING.STARTER_CLINICA : PRICING.STARTER;
  const proPricing = isClinica ? PRICING.PRO_CLINICA : PRICING.PRO;
  const starterTitle = isClinica ? "Starter Clínica" : "Starter";
  const proTitle = isClinica ? "Pro Clínica" : "Pro";
  const starterFeatures = isClinica
    ? starterClinicaPlanFeatures(getPlanLimits("PRO"))
    : starterPlanFeatures(getPlanLimits("STARTER"));
  const proFeatures = isClinica
    ? proClinicaPlanFeatures(getPlanLimits("PRO"))
    : proPlanFeatures(getPlanLimits("PRO"));

  return (
    <div className={`grid gap-6 ${isClinica ? "md:grid-cols-2 md:max-w-3xl md:mx-auto" : "md:grid-cols-3"}`}>
      {!isClinica ? (
      <Card className="flex flex-col border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Check className="h-5 w-5 text-slate-500" />
            Free
          </CardTitle>
          <CardDescription className="text-slate-600 dark:text-slate-400">
            Para experimentar e conhecer o AI.Evolui
          </CardDescription>
          <div className="mt-4">
            <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">R$ 0</span>
            <span className="ml-1 text-sm text-slate-500 dark:text-slate-400">/mês</span>
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <ul className="mb-6 space-y-3 text-slate-600 dark:text-slate-400">
            {freePlanFeatures(getPlanLimits("FREE")).map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                <span>{f}</span>
              </li>
            ))}
            <li className="flex items-start gap-2 text-sm">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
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

      <Card className="flex flex-col border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Zap className="h-5 w-5 text-green-600 dark:text-green-400" />
            {starterTitle}
          </CardTitle>
          <CardDescription className="text-slate-600 dark:text-slate-400">
            {isClinica
              ? "Recursos Pro completos para equipes com até 3 acessos"
              : "Tração e engajamento na prática clínica"}
          </CardDescription>
          <div className="mt-4">
            <PriceBlock
              monthly={starterPricing.monthly}
              annualPerMonth={starterPricing.annualPerMonth}
              annualTotal={starterPricing.annualTotal}
              isAnnual={isAnnual}
            />
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <ul className="mb-6 space-y-3 text-slate-600 dark:text-slate-400">
            {starterFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                <span>{f}</span>
              </li>
            ))}
            {!isClinica ? (
              <li className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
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

      <Card className="relative flex flex-col border-2 border-green-600 bg-white shadow-lg shadow-green-600/15 dark:border-green-500 dark:bg-slate-900">
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-green-600 px-3 py-1 text-xs font-bold text-white">
          Recomendado
        </div>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Crown className="h-5 w-5 text-green-600 dark:text-green-400" />
            {proTitle}
          </CardTitle>
          <CardDescription className="text-slate-600 dark:text-slate-400">
            {isClinica ? "Clínica em escala com até 6 acessos simultâneos" : "Escala e clínica inteligente"}
          </CardDescription>
          <div className="mt-4">
            <PriceBlock
              monthly={proPricing.monthly}
              annualPerMonth={proPricing.annualPerMonth}
              annualTotal={proPricing.annualTotal}
              isAnnual={isAnnual}
            />
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <ul className="mb-6 space-y-3 text-slate-600 dark:text-slate-400">
            {proFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                <span>{f}</span>
              </li>
            ))}
            {!isClinica ? (
              <li className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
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
