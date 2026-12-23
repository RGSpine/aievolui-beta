import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { hasAdminRole, resolveSessionEmail } from "@/lib/plan-limits";
import { getPlatformUsageMetrics } from "@/lib/analytics/platform-metrics";

/**
 * Endpoint interno (somente ADMIN) com métricas agregadas e anônimas da
 * plataforma. Nenhum dado identificável de paciente é retornado.
 *
 * GET /api/admin/platform-metrics
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const sessionEmail = resolveSessionEmail(authUser.email, null);
  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
    },
    select: { role: true, isBlocked: true, email: true },
  });

  if (!dbUser || dbUser.isBlocked) {
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }
  if (!hasAdminRole(dbUser.role, resolveSessionEmail(authUser.email, dbUser.email))) {
    return NextResponse.json({ error: "Acesso negado. Apenas administradores." }, { status: 403 });
  }

  const metrics = await getPlatformUsageMetrics();
  return NextResponse.json({ metrics });
}
