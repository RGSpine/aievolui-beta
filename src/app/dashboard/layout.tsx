import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { Suspense } from "react";
import { DashboardSubnavChrome } from "@/components/dashboard/DashboardSubnavChrome";
import { EvolutionJobRecoveryBanner } from "@/components/dashboard/EvolutionJobRecoveryBanner";
import { PlanAccessGateClient } from "@/components/dashboard/PlanAccessGateClient";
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

  const sessionEmail = resolveSessionEmail(authUser.email, dbUser.email);
  const maxSessions = getMaxConcurrentSessionsForPlan(
    dbUser.plan,
    sessionEmail,
    dbUser.isInfluencer,
  );
  if (Number.isFinite(maxSessions)) {
    const deviceId = (await cookies()).get(ACCESS_SESSION_COOKIE)?.value?.trim();
    // Sem cookie: o AccessSessionGuard no cliente registra o dispositivo.
    // Com cookie inválido/expulso: bloqueia no servidor antes de renderizar.
    if (deviceId) {
      const active = await isAccessSessionActive({ userId: dbUser.id, deviceId });
      if (!active) {
        redirect("/login?reason=access_limit");
      }
    }
  }

  const planAccessGate = await getPlanAccessGate();
  const intraCtx = await getIntraUserContext();

  return (
    <DashboardSubnavChrome>
      <Suspense fallback={null}>
        <EvolutionJobRecoveryBanner />
      </Suspense>
      {planAccessGate ? <PlanAccessGateClient gate={planAccessGate} /> : null}
      {intraCtx?.requiresProfileSelection ? (
        <IntraUserProfileGate profiles={intraCtx.profiles} />
      ) : (
        children
      )}
    </DashboardSubnavChrome>
  );
}
