import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { cleanupGhostPatients } from "@/app/actions/patient";
import { hasAdminRole } from "@/lib/plan-limits";

/**
 * Remove pacientes fantasma (0 evoluções) em todo o sistema.
 * Apenas ADMIN. Use após corrigir o bug de criação prematura no ai.ts.
 *
 * GET /api/admin/cleanup-ghost-patients
 */
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser } } = await supabase.auth.getUser();

    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, message: "Não autenticado" },
        { status: 401 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { role: true },
    });

    if (!dbUser || !hasAdminRole(dbUser.role, authUser.email)) {
      return NextResponse.json(
        { success: false, message: "Acesso negado. Apenas administradores." },
        { status: 403 }
      );
    }

    const result = await cleanupGhostPatients();

    if (!result.success) {
      return NextResponse.json(
        { success: false, message: result.error },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      deletedCount: result.deletedCount ?? 0,
      deletedNames: result.deletedNames ?? [],
    });
  } catch (error) {
    console.error("[cleanup-ghost-patients]", error);
    return NextResponse.json(
      { success: false, message: "Erro ao executar limpeza" },
      { status: 500 }
    );
  }
}
