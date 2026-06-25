"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { PlanSegment } from "@/lib/plan-tier";
import { PlanBillingToggles } from "@/components/planos/PlanBillingToggles";
import { PlanWhiteLabelHook } from "@/components/planos/PlanWhiteLabelHook";
import {
  PLAN_SIGNUP_HERO_CTA_CLASS,
  PlanPricingCardsPublic,
} from "@/components/planos/PlanPricingCardsPublic";

export default function PublicPlanosPage() {
  const [segment, setSegment] = useState<PlanSegment>("INDIVIDUAL");
  const [isAnnual, setIsAnnual] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white/80 px-4 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
        <div className="container mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link
            href="/"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            ← Voltar ao início
          </Link>
          <Link href="/login">
            <Button
              variant="outline"
              className="border-slate-300 bg-white font-semibold text-blue-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-blue-400"
            >
              Fazer login
            </Button>
          </Link>
        </div>
      </header>

      <div className="container mx-auto max-w-5xl px-4 py-8">
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-3xl font-bold text-slate-900 dark:text-slate-100">Planos</h1>
          <p className="mb-6 text-slate-600 dark:text-slate-400">
            Escolha o plano ideal para seu uso do AI.Evolui
          </p>

          <div className="mx-auto mb-6 max-w-md">
            <Button className={PLAN_SIGNUP_HERO_CTA_CLASS} asChild>
              <Link href="/register">Se cadastre agora!</Link>
            </Button>
          </div>

          <PlanBillingToggles
            segment={segment}
            isAnnual={isAnnual}
            onSegmentChange={setSegment}
            onBillingChange={setIsAnnual}
          />

          <PlanWhiteLabelHook href="/plataforma-personalizada" className="mt-6" />
        </div>

        <PlanPricingCardsPublic segment={segment} isAnnual={isAnnual} />

        <p className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Já tem conta?{" "}
          <Link href="/login" className="font-medium text-blue-600 hover:underline dark:text-blue-400">
            Faça login
          </Link>{" "}
          e assine direto no painel.
        </p>
      </div>
    </div>
  );
}
