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
import { canOfferAudienceSwitch, hasPatientLogin } from "@/lib/auth/dual-audience";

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
    const b2cPatient = await prisma.patient.findUnique({
      where: { authUserId: authUser.id },
      select: { id: true },
    });
    if (b2cPatient) redirect("/mapa-saude");
    redirect("/register/complete");
  }

  if (!isProfessionalProfileComplete(dbUser)) {
    redirect("/register/complete");
  }

  if (dbUser.isBlocked) {
    redirect("/login?reason=blocked");
  }

  const headerStore = await headers();
  // Só confiar em x-pathname (injetado pelo proxy) para hard-block server.
  // Fallback via referer/next-url em request de /planos gerava pathname falso →
  // redirect("/dashboard/planos") em loop de HTTP 307.
  const proxyPath = headerStore.get("x-pathname")?.trim() ?? "";
  const proxyOnPlanos =
    proxyPath === "/dashboard/planos" || proxyPath.startsWith("/dashboard/planos/");
  // Acesso ao produto: só Stripe (ou influenciador). O texto de `plan` NÃO libera.
  const checkoutPending = needsBasicoCheckout({
    basicoCheckoutRequired: dbUser.basicoCheckoutRequired,
    stripeSubscriptionId: dbUser.stripeSubscriptionId,
    isInfluencer: dbUser.isInfluencer,
    plan: dbUser.plan,
  });

  const sessionEmail = resolveSessionEmail(authUser.email, dbUser.email);

  // Hard-block: sem Stripe → só planos. Nunca ejetar /planos por nome de plano.
  // Sem x-pathname: PendingCheckoutGate + cookie aievolui_paid cobrem sem 307 loop.
  if (
    checkoutPending &&
    proxyPath.startsWith("/dashboard") &&
    !proxyOnPlanos
  ) {
    redirect("/dashboard/planos?from=signup");
  }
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

  const activeIntraUser = intraCtx?.activeIntraUser
    ? {
        id: intraCtx.activeIntraUser.id,
        name: intraCtx.activeIntraUser.name,
        color: intraCtx.activeIntraUser.color,
        role: intraCtx.activeIntraUser.role,
      }
    : null;
  const isTeamPlan = Boolean(intraCtx?.isClinica);
  const canSwitchIntraUser = Boolean(
    isTeamPlan && (intraCtx?.intraUserCount ?? 0) > 1,
  );
  const showPatientMap = canOfferAudienceSwitch({
    hasProfessionalAccount: true,
    hasPatientLogin: await hasPatientLogin(authUser.id),
  });

  const product = intraCtx?.requiresProfileSelection ? (
    <IntraUserProfileGate profiles={intraCtx.profiles} />
  ) : (
    children
  );

  return (
    <DashboardSubnavChrome
      activeIntraUser={activeIntraUser}
      isTeamPlan={isTeamPlan}
      canSwitchIntraUser={canSwitchIntraUser}
      showPatientMap={showPatientMap}
    >
      <Suspense fallback={null}>
        <EvolutionJobRecoveryBanner />
      </Suspense>
      {planAccessGate ? <PlanAccessGateClient gate={planAccessGate} /> : null}
      {product}
    </DashboardSubnavChrome>
  );
}
