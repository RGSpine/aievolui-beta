import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { hasAdminRole } from "@/lib/plan-limits";
import { dispatchLegacyFreeSunsetEmails } from "@/lib/legacy-free-sunset-dispatch";
import { logger } from "@/lib/logger";

/**
 * POST protegido (admin): dispara lote de e-mails de migração gratuito → Básico.
 */
export async function POST(_request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser?.email) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email }],
    },
    select: { role: true, email: true },
  });

  if (!dbUser || !hasAdminRole(dbUser.role, authUser.email)) {
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }

  const result = await dispatchLegacyFreeSunsetEmails();
  logger.info("Admin: legacy-free-sunset disparado", {
    feature: "api/admin/legacy-free-sunset",
    adminEmail: dbUser.email,
    ...result,
  });
  return NextResponse.json({ ok: true, ...result });
}
