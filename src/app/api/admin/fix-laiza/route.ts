import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { hasAdminRole } from "@/lib/plan-limits";

/**
 * Vincula a paciente Laiza ao usuário admin (robertoguanaes@gmail.com)
 * 
 * GET /api/admin/fix-laiza
 */
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authUser?.email) {
      return NextResponse.json({ success: false, message: "Não autenticado" }, { status: 401 });
    }

    // Buscar usuário logado
    const currentUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true, email: true, role: true },
    });

    if (!currentUser || !hasAdminRole(currentUser.role, authUser.email)) {
      return NextResponse.json({ success: false, message: "Apenas admins" }, { status: 403 });
    }

    // Buscar paciente Laiza órfã
    const laiza = await prisma.patient.findFirst({
      where: { 
        name: { contains: 'Laiza', mode: 'insensitive' },
        userId: null
      }
    });

    if (!laiza) {
      return NextResponse.json({ 
        success: false, 
        message: "Paciente Laiza não encontrada ou já vinculada" 
      });
    }

    // Vincular ao usuário atual
    await prisma.patient.update({
      where: { id: laiza.id },
      data: { userId: currentUser.id }
    });

    // Verificar evoluções com tags
    const evolutionsWithTags = await prisma.evolution.count({
      where: {
        patient: { userId: currentUser.id },
        tags: { isEmpty: false }
      }
    });

    return NextResponse.json({
      success: true,
      message: `Paciente "${laiza.name}" vinculada a ${currentUser.email}`,
      evolutionsWithTagsNow: evolutionsWithTags
    });
  } catch (error) {
    console.error("Erro:", error);
    return NextResponse.json({ success: false, message: "Erro interno" }, { status: 500 });
  }
}
