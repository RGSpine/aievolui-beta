"use client";

import Link from "next/link";
import { ArrowLeft, Crown, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  premiumAvailabilityMessage,
  premiumFeatureUpsellPath,
  type PremiumFeatureDef,
  type PremiumRequiredPlan,
} from "@/lib/premium-feature-upsell";

type Props = {
  feature: PremiumFeatureDef;
  featureId?: string;
};

function PlanBadge({ requiredPlan }: { requiredPlan: PremiumRequiredPlan }) {
  if (requiredPlan === "PRO") {
    return (
      <Badge className="border-green-500/30 bg-green-500/15 text-green-800 dark:text-green-300">
        <Crown className="mr-1 h-3 w-3" aria-hidden />
        PRO
      </Badge>
    );
  }
  return (
    <Badge className="border-blue-500/30 bg-blue-500/15 text-blue-800 dark:text-blue-300">
      <Zap className="mr-1 h-3 w-3" aria-hidden />
      STARTER
    </Badge>
  );
}

export function PremiumFeatureUpsellScreen({ feature, featureId }: Props) {
  return (
    <div className="min-h-[calc(100dvh-3.5rem)] bg-gradient-to-b from-slate-100 via-blue-50/80 to-slate-50 px-4 py-10 dark:from-slate-950 dark:via-blue-950/30 dark:to-slate-950">
      <div className="container mx-auto max-w-lg">
        <Button
          variant="ghost"
          size="sm"
          className="mb-6 -ml-2 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          asChild
        >
          <Link href="/dashboard">
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden />
            Voltar ao dashboard
          </Link>
        </Button>

        <Card className="overflow-hidden border-2 border-blue-200/80 bg-white shadow-xl shadow-blue-500/10 dark:border-blue-800/50 dark:bg-slate-900 dark:shadow-blue-950/30">
          <div className="h-1.5 bg-gradient-to-r from-blue-600 via-emerald-500 to-green-600" aria-hidden />
          <CardHeader className="space-y-4 pb-2 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-600 shadow-lg shadow-blue-500/25">
              <Sparkles className="h-8 w-8 text-white" aria-hidden />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <CardTitle className="text-2xl text-slate-900 dark:text-slate-100">
                {feature.title}
              </CardTitle>
              <PlanBadge requiredPlan={feature.requiredPlan} />
            </div>
            <CardDescription className="text-base leading-relaxed text-slate-600 dark:text-slate-400">
              {feature.description}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 pb-8 pt-2 text-center">
            <p className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              {premiumAvailabilityMessage(feature.requiredPlan)}
            </p>
            <p className="text-base text-slate-600 dark:text-slate-400">
              Quer ter acesso a essas ferramentas? Faça seu upgrade!
            </p>
            <Button
              asChild
              size="lg"
              className="h-12 w-full bg-gradient-to-r from-green-600 to-emerald-600 text-base font-semibold text-white hover:from-green-700 hover:to-emerald-700"
            >
              <Link href="/dashboard/planos">Ver planos e fazer upgrade</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function PremiumFeatureUpsellFallback() {
  return (
    <PremiumFeatureUpsellScreen
      feature={{
        requiredPlan: "PRO",
        title: "Recurso premium",
        description: "Esta ferramenta faz parte dos planos pagos do AI.Evolui.",
      }}
    />
  );
}

export { premiumFeatureUpsellPath };
