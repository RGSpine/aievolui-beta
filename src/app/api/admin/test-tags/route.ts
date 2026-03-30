import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getClinicalStats } from "@/app/actions/stats";
import { hasAdminRole } from "@/lib/plan-limits";

/**
 * API para testar a normalização de tags
 * 
 * GET /api/admin/test-tags
 */
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authUser?.email) {
      return NextResponse.json({ success: false, message: "Não autenticado" }, { status: 401 });
    }

    // Buscar usuário
    const currentUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true, email: true, role: true },
    });

    if (!currentUser) {
      return NextResponse.json({ success: false, message: "Usuário não encontrado" }, { status: 404 });
    }

    if (!hasAdminRole(currentUser.role, authUser.email)) {
      return NextResponse.json({ success: false, message: "Acesso negado. Apenas administradores." }, { status: 403 });
    }

    // Buscar evoluções com tags do usuário
    const evolutions = await prisma.evolution.findMany({
      where: {
        patient: { userId: currentUser.id },
        tags: { isEmpty: false }
      },
      select: {
        id: true,
        tags: true,
        patient: { select: { name: true } }
      }
    });

    // Chamar getClinicalStats para ver o resultado
    const clinicalStats = await getClinicalStats();

    return NextResponse.json({
      success: true,
      user: currentUser.email,
      rawEvolutions: evolutions.map(e => ({
        patient: e.patient?.name,
        tags: e.tags
      })),
      clinicalStatsResult: clinicalStats
    });
  } catch (error) {
    console.error("Erro:", error);
    return NextResponse.json({ success: false, message: "Erro interno" }, { status: 500 });
  }
}
