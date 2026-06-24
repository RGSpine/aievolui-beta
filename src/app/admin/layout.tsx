import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { hasAdminRole, resolveSessionEmail } from "@/lib/plan-limits";
import { AdminNav } from "@/components/admin/AdminNav";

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
    select: { role: true, isBlocked: true, email: true },
  });

  if (!dbUser || dbUser.isBlocked) {
    redirect("/login");
  }

  if (!hasAdminRole(dbUser.role, resolveSessionEmail(authUser.email, dbUser.email))) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="container mx-auto px-4 py-8">
        <AdminNav />
        {children}
      </div>
    </div>
  );
}
