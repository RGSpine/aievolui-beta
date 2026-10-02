"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import {
  PremiumFeatureUpsellFallback,
  PremiumFeatureUpsellScreen,
} from "@/components/premium/PremiumFeatureUpsellScreen";
import { parsePremiumFeatureId, PREMIUM_FEATURES } from "@/lib/premium-feature-upsell";

function UpgradeContent() {
  const searchParams = useSearchParams();
  const featureId = parsePremiumFeatureId(searchParams.get("feature"));
  const feature = featureId ? PREMIUM_FEATURES[featureId] : null;

  if (!feature) {
    return <PremiumFeatureUpsellFallback />;
  }

  return <PremiumFeatureUpsellScreen feature={feature} featureId={featureId ?? undefined} />;
}

export default function UpgradePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-label="Carregando" />
        </div>
      }
    >
      <UpgradeContent />
    </Suspense>
  );
}
