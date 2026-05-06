import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { DashboardSubnavChrome } from "@/components/dashboard/DashboardSubnavChrome";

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
    select: { isBlocked: true },
  });

  if (dbUser?.isBlocked) {
    redirect("/login?reason=blocked");
  }

  return <DashboardSubnavChrome>{children}</DashboardSubnavChrome>;
}
