import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { Suspense } from "react";
import { DashboardSubnavChrome } from "@/components/dashboard/DashboardSubnavChrome";
import { EvolutionJobRecoveryBanner } from "@/components/dashboard/EvolutionJobRecoveryBanner";
import { PlanAccessGateClient } from "@/components/dashboard/PlanAccessGateClient";
import { getPlanAccessGate } from "@/app/actions/plan-access";
import { isProfessionalProfileComplete } from "@/lib/auth/google-profile";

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

  const planAccessGate = await getPlanAccessGate();

  return (
    <DashboardSubnavChrome>
      <Suspense fallback={null}>
        <EvolutionJobRecoveryBanner />
      </Suspense>
      {planAccessGate ? <PlanAccessGateClient gate={planAccessGate} /> : null}
      {children}
    </DashboardSubnavChrome>
  );
}
