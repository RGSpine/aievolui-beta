"use client";

import Link from "next/link";
import { Crown, Lock, Zap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  premiumFeatureUpsellPath,
  type PremiumFeatureId,
  PREMIUM_FEATURES,
} from "@/lib/premium-feature-upsell";

type Props = {
  featureId: PremiumFeatureId;
  className?: string;
  /** Conteúdo real quando o usuário tem acesso — passado pelo pai via ProFeatureGate pattern */
  children?: React.ReactNode;
  allowed: boolean;
};

/**
 * Mostra o conteúdo real ou um card clicável (mesmo lugar visual) que leva à página de upgrade.
 */
export function PremiumFeatureTeaserCard({
  featureId,
  className,
  children,
  allowed,
}: Props) {
  if (allowed) {
    return className ? <div className={cn("h-full min-h-0", className)}>{children}</div> : <>{children}</>;
  }

  const feature = PREMIUM_FEATURES[featureId];
  const href = premiumFeatureUpsellPath(featureId);
  const isPro = feature.requiredPlan === "PRO";

  return (
    <Link href={href} className={cn("group block", className)}>
      <Card
        className={cn(
          "h-full cursor-pointer border-dashed transition-all hover:shadow-lg",
          isPro
            ? "border-green-500/40 bg-gradient-to-b from-green-50/60 to-white hover:border-green-500/60 dark:from-green-950/20 dark:to-slate-900 dark:hover:border-green-500/50"
            : "border-blue-500/40 bg-gradient-to-b from-blue-50/60 to-white hover:border-blue-500/60 dark:from-blue-950/20 dark:to-slate-900 dark:hover:border-blue-500/50",
        )}
      >
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-slate-900 dark:text-slate-100">
            {feature.title}
            <Badge
              variant="outline"
              className={
                isPro
                  ? "border-green-500/40 text-green-800 dark:text-green-300"
                  : "border-blue-500/40 text-blue-800 dark:text-blue-300"
              }
            >
              {isPro ? (
                <>
                  <Crown className="mr-1 h-3 w-3" aria-hidden />
                  PRO
                </>
              ) : (
                <>
                  <Zap className="mr-1 h-3 w-3" aria-hidden />
                  STARTER
                </>
              )}
            </Badge>
          </CardTitle>
          <CardDescription>{feature.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <div
            className={cn(
              "flex items-center justify-center gap-2 rounded-lg border px-4 py-6 text-sm font-medium transition-colors",
              isPro
                ? "border-green-500/30 bg-green-500/10 text-green-800 group-hover:bg-green-500/15 dark:text-green-300"
                : "border-blue-500/30 bg-blue-500/10 text-blue-800 group-hover:bg-blue-500/15 dark:text-blue-300",
            )}
          >
            <Lock className="h-4 w-4 shrink-0" aria-hidden />
            Toque para conhecer e fazer upgrade
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
