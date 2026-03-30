import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { hasAdminRole } from "@/lib/plan-limits";

export default async function AdminLayout({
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
    redirect("/login?redirect=/admin");
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [
        { authUserId: authUser.id },
        { email: authUser.email ?? "" },
      ],
    },
    select: { role: true, isBlocked: true },
  });

  if (!dbUser || dbUser.isBlocked) {
    redirect("/login");
  }

  if (!hasAdminRole(dbUser.role, authUser.email)) {
    redirect("/dashboard");
  }

  return <>{children}</>;
}
