import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { Suspense } from "react";
import { DashboardSubnavChrome } from "@/components/dashboard/DashboardSubnavChrome";
import { EvolutionJobRecoveryBanner } from "@/components/dashboard/EvolutionJobRecoveryBanner";
import { PlanAccessGateClient } from "@/components/dashboard/PlanAccessGateClient";
import { PendingCheckoutGate } from "@/components/dashboard/PendingCheckoutGate";
import { getPlanAccessGate } from "@/app/actions/plan-access";
import { IntraUserProfileGate } from "@/components/dashboard/team/IntraUserProfileGate";
import { getIntraUserContext } from "@/lib/intra-user/context";
import { isProfessionalProfileComplete } from "@/lib/auth/google-profile";
import {
  ACCESS_SESSION_COOKIE,
  getMaxConcurrentSessionsForPlan,
  isAccessSessionActive,
} from "@/lib/access-session";
import { resolveSessionEmail } from "@/lib/plan-limits";
import { needsBasicoCheckout } from "@/lib/basico-plan";

function resolveDashboardPathname(headerStore: Headers): string {
  const fromProxy = headerStore.get("x-pathname")?.trim() ?? "";
  if (fromProxy) return fromProxy;
  const nextUrl = headerStore.get("next-url")?.trim() ?? "";
  if (nextUrl) {
    try {
      return new URL(nextUrl, "http://localhost").pathname;
    } catch {
      /* ignore */
    }
  }
  const referer = headerStore.get("referer")?.trim() ?? "";
  if (referer) {
    try {
      return new URL(referer).pathname;
    } catch {
      /* ignore */
    }
  }
  return "";
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    redirect("/login");
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [
        { authUserId: authUser.id },
        { email: authUser.email ?? "" },
      ],
    },
    select: {
      id: true,
      email: true,
      plan: true,
      isInfluencer: true,
      isBlocked: true,
      profession: true,
      councilType: true,
      councilNumber: true,
      stripeSubscriptionId: true,
      basicoCheckoutRequired: true,
    },
  });

  if (!dbUser) {
    redirect("/register/complete");
  }

  if (!isProfessionalProfileComplete(dbUser)) {
    redirect("/register/complete");
  }

  if (dbUser.isBlocked) {
    redirect("/login?reason=blocked");
  }

  const pathname = resolveDashboardPathname(await headers());
  const onPlanos =
    pathname === "/dashboard/planos" || pathname.startsWith("/dashboard/planos/");
  const checkoutPending = needsBasicoCheckout({
    basicoCheckoutRequired: dbUser.basicoCheckoutRequired,
    stripeSubscriptionId: dbUser.stripeSubscriptionId,
    isInfluencer: dbUser.isInfluencer,
    plan: dbUser.plan,
  });
  // Hard-block server: pathname conhecido e fora de planos → redireciona.
  // Pathname vazio: PendingCheckoutGate (client) impede o produto sem loop de redirect.
  if (checkoutPending && pathname.length > 0 && !onPlanos) {
    redirect("/dashboard/planos?from=signup");
  }

  const sessionEmail = resolveSessionEmail(authUser.email, dbUser.email);
  const maxSessions = getMaxConcurrentSessionsForPlan(
    dbUser.plan,
    sessionEmail,
    dbUser.isInfluencer,
  );
  if (!checkoutPending && Number.isFinite(maxSessions)) {
    const deviceId = (await cookies()).get(ACCESS_SESSION_COOKIE)?.value?.trim();
    if (deviceId) {
      const active = await isAccessSessionActive({ userId: dbUser.id, deviceId });
      if (!active) {
        redirect("/login?reason=access_limit");
      }
    }
  }

  // Checkout pendente: shell mínimo SEM sidebar/menu.
  // O chrome completo prefetcheia Links para /dashboard/*; o hard-block abaixo
  // responde com redirect → /planos, e o App Router remonta a página em loop
  // (tela branca + GET /dashboard/planos infinito).
  if (checkoutPending) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <PendingCheckoutGate>{children}</PendingCheckoutGate>
      </div>
    );
  }

  const planAccessGate = await getPlanAccessGate();
  const intraCtx = await getIntraUserContext();

  const product = intraCtx?.requiresProfileSelection ? (
    <IntraUserProfileGate profiles={intraCtx.profiles} />
  ) : (
    children
  );

  return (
    <DashboardSubnavChrome>
      <Suspense fallback={null}>
        <EvolutionJobRecoveryBanner />
      </Suspense>
      {planAccessGate ? <PlanAccessGateClient gate={planAccessGate} /> : null}
      {product}
    </DashboardSubnavChrome>
  );
}
