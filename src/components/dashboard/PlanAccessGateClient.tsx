"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { PlanAccessGate } from "@/app/actions/plan-access";
import { LegacyFreeSunsetBanner } from "@/components/dashboard/LegacyFreeSunsetBanner";

type Props = {
  gate: PlanAccessGate;
};

const PLANOS_PATH = "/dashboard/planos";

export function PlanAccessGateClient({ gate }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const redirected = useRef(false);

  useEffect(() => {
    if (redirected.current) return;

    const onPlanos = pathname === PLANOS_PATH || pathname.startsWith(`${PLANOS_PATH}/`);

    if (gate.needsBasicoCheckout && !onPlanos) {
      redirected.current = true;
      router.replace(`${PLANOS_PATH}?checkout=basico`);
      return;
    }

    if (gate.legacyGraceExpired && !onPlanos) {
      redirected.current = true;
      router.replace(`${PLANOS_PATH}?legacy=expired`);
    }
  }, [gate.needsBasicoCheckout, gate.legacyGraceExpired, pathname, router]);

  if (!gate.showLegacySunsetBanner) return null;

  return (
    <div className="container mx-auto max-w-5xl px-4 pt-4">
      <LegacyFreeSunsetBanner
        daysRemaining={gate.legacyGraceDaysRemaining ?? LEGACY_GRACE_FALLBACK_DAYS}
      />
    </div>
  );
}

const LEGACY_GRACE_FALLBACK_DAYS = 7;
