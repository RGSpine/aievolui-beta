"use server";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { isPlatformOwnerEmail, resolveSessionEmail } from "@/lib/plan-limits";
import {
  isLegacyFreeGraceExpired,
  legacyFreeGraceDaysRemaining,
  needsBasicoCheckout,
  shouldShowLegacyFreeSunsetBanner,
} from "@/lib/basico-plan";

export type PlanAccessGate = {
  needsBasicoCheckout: boolean;
  showLegacySunsetBanner: boolean;
  legacyGraceDaysRemaining: number | null;
  legacyGraceExpired: boolean;
};

export async function getPlanAccessGate(): Promise<PlanAccessGate | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser?.id) return null;

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
    },
    select: {
      plan: true,
      email: true,
      isInfluencer: true,
      stripeSubscriptionId: true,
      basicoCheckoutRequired: true,
      legacyFreeSunsetNoticeSentAt: true,
      legacyFreeSunsetEndsAt: true,
    },
  });

  if (!dbUser) return null;

  const sessionEmail = resolveSessionEmail(authUser.email, dbUser.email);
  if (isPlatformOwnerEmail(sessionEmail) || dbUser.isInfluencer) {
    return {
      needsBasicoCheckout: false,
      showLegacySunsetBanner: false,
      legacyGraceDaysRemaining: null,
      legacyGraceExpired: false,
    };
  }

  const migrationUser = {
    plan: dbUser.plan,
    stripeSubscriptionId: dbUser.stripeSubscriptionId,
    isInfluencer: dbUser.isInfluencer,
    basicoCheckoutRequired: dbUser.basicoCheckoutRequired,
    legacyFreeSunsetNoticeSentAt: dbUser.legacyFreeSunsetNoticeSentAt,
    legacyFreeSunsetEndsAt: dbUser.legacyFreeSunsetEndsAt,
  };

  return {
    needsBasicoCheckout: needsBasicoCheckout(migrationUser),
    showLegacySunsetBanner: shouldShowLegacyFreeSunsetBanner(migrationUser),
    legacyGraceDaysRemaining: legacyFreeGraceDaysRemaining(dbUser.legacyFreeSunsetEndsAt),
    legacyGraceExpired: isLegacyFreeGraceExpired(migrationUser),
  };
}
