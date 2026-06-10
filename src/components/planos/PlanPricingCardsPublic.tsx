"use client";

import Link from "next/link";
import { Check, Crown, Zap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  PRICING,
  freePlanFeatures,
  getPlanLimits,
  proPlanFeatures,
  starterPlanFeatures,
} from "@/lib/plan-pricing-display";

export const PLAN_PRIMARY_CTA_CLASS =
  "flex h-auto min-h-12 w-full items-center justify-center whitespace-normal bg-blue-600 px-4 py-5 text-center text-base font-semibold leading-snug text-white shadow-xl transition-all hover:scale-105 hover:bg-blue-700 hover:shadow-2xl sm:px-8 sm:py-6 sm:text-lg";

/** CTA principal no topo da página pública de planos — destaque acima dos cards. */
export const PLAN_SIGNUP_HERO_CTA_CLASS =
  "h-auto min-h-14 w-full whitespace-normal bg-blue-600 px-6 py-5 text-3xl font-semibold leading-tight text-white shadow-xl transition-all hover:scale-105 hover:bg-blue-700 hover:shadow-2xl sm:px-8 sm:py-6 sm:text-3xl";

type Props = {
  isAnnual: boolean;
};

export function PlanPricingCardsPublic({ isAnnual }: Props) {
  return (
    <div className="grid gap-6 md:grid-cols-3">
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
          </ul>
          <div className="mt-auto pt-4">
            <Button className={PLAN_PRIMARY_CTA_CLASS} asChild>
              <Link href="/register">Começar grátis</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="flex flex-col border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Zap className="h-5 w-5 text-green-600 dark:text-green-400" />
            Starter
          </CardTitle>
          <CardDescription className="text-slate-600 dark:text-slate-400">
            Tração e engajamento na prática clínica
          </CardDescription>
          <div className="mt-4">
            {isAnnual ? (
              <>
                <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                  R$ {PRICING.STARTER.annualPerMonth}
                </span>
                <span className="ml-1 text-sm text-slate-500 dark:text-slate-400">/mês</span>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Cobrado anualmente: R$ {PRICING.STARTER.annualTotal}
                </p>
              </>
            ) : (
              <>
                <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                  R$ {PRICING.STARTER.monthly}
                </span>
                <span className="ml-1 text-sm text-slate-500 dark:text-slate-400">/mês</span>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <ul className="mb-6 space-y-3 text-slate-600 dark:text-slate-400">
            {starterPlanFeatures(getPlanLimits("STARTER")).map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                <span>{f}</span>
              </li>
            ))}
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
            Pro
          </CardTitle>
          <CardDescription className="text-slate-600 dark:text-slate-400">
            Escala e clínica inteligente
          </CardDescription>
          <div className="mt-4">
            {isAnnual ? (
              <>
                <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                  R$ {PRICING.PRO.annualPerMonth}
                </span>
                <span className="ml-1 text-sm text-slate-500 dark:text-slate-400">/mês</span>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Cobrado anualmente: R$ {PRICING.PRO.annualTotal}
                </p>
              </>
            ) : (
              <>
                <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                  R$ {PRICING.PRO.monthly}
                </span>
                <span className="ml-1 text-sm text-slate-500 dark:text-slate-400">/mês</span>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <ul className="mb-6 space-y-3 text-slate-600 dark:text-slate-400">
            {proPlanFeatures(getPlanLimits("PRO")).map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                <span>{f}</span>
              </li>
            ))}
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
