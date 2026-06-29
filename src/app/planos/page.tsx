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
    <div className="min-h-screen bg-background text-foreground ">
      <header className="border-b border-border bg-card/80 px-4 py-4 backdrop-blur dark:bg-card/80">
        <div className="container mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link
            href="/"
            className="text-sm font-medium text-muted-foreground hover:text-foreground dark:text-muted-foreground hover:text-foreground"
          >
            ← Voltar ao início
          </Link>
          <Link href="/login">
            <Button
              variant="outline"
              className="border-border bg-card font-semibold text-primary   dark:text-primary"
            >
              Fazer login
            </Button>
          </Link>
        </div>
      </header>

      <div className="container mx-auto max-w-5xl px-4 py-8">
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-3xl font-bold text-foreground">Planos</h1>
          <p className="mb-6 text-muted-foreground">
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

        <p className="mt-8 text-center text-sm text-muted-foreground">
          Já tem conta?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline dark:text-primary">
            Faça login
          </Link>{" "}
          e assine direto no painel.
        </p>
      </div>
    </div>
  );
}
