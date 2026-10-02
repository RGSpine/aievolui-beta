import { getYieldDashboard } from "@/app/actions/yield-config";
import { DEFAULT_YIELD_CONFIG } from "@/lib/marketplace/yield-schema";
import { PremiumFeatureUpsellScreen } from "@/components/premium/PremiumFeatureUpsellScreen";
import { PREMIUM_FEATURES } from "@/lib/premium-feature-upsell";
import { YieldManagementClient } from "@/components/b2b/YieldManagementClient";

export default async function GestaoInteligentePage() {
  const result = await getYieldDashboard();

  if (!result.success && result.code === "PLAN_REQUIRED") {
    return (
      <PremiumFeatureUpsellScreen
        feature={PREMIUM_FEATURES["yield-management"]}
        featureId="yield-management"
      />
    );
  }

  const initial = result.success
    ? result.data
    : { config: DEFAULT_YIELD_CONFIG, windows: [], slots: [] };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 safe-area-pb">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Marketplace de horários
        </h1>
        <p className="text-sm text-muted-foreground">
          Configure por botões ou por áudio — mesma regra. Horários só entram no
          marketplace quando você optar (voz ou «Ofertar com desconto»).
        </p>
      </header>
      <YieldManagementClient initial={initial} />
    </div>
  );
}
