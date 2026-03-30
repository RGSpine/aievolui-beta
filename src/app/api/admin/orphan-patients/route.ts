import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { hasAdminRole } from "@/lib/plan-limits";

/**
 * API Route para listar pacientes órfãos (sem userId)
 * Mostra detalhes de cada paciente e suas evoluções
 * 
 * GET /api/admin/orphan-patients
 */
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authUser?.email) {
      return NextResponse.json({ success: false, message: "Não autenticado" }, { status: 401 });
    }

    // Verificar se é admin
    const adminUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true, role: true },
    });

    if (!adminUser || !hasAdminRole(adminUser.role, authUser.email)) {
      return NextResponse.json({ success: false, message: "Apenas admins" }, { status: 403 });
    }

    // Buscar pacientes órfãos com suas evoluções
    const orphanPatients = await prisma.patient.findMany({
      where: { userId: null },
      include: {
        evolutions: {
          select: {
            id: true,
            date: true,
            pdfUrl: true,
            content: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        _count: {
          select: { evolutions: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Formatar dados para exibição
    const formattedPatients = orphanPatients.map(p => ({
      id: p.id,
      name: p.name,
      age: p.age,
      createdAt: p.createdAt.toISOString().split('T')[0],
      totalEvolutions: p._count.evolutions,
      evolutions: p.evolutions.map(e => ({
        id: e.id,
        date: e.date.toISOString().split('T')[0],
        hasPdfUrl: !!e.pdfUrl,
        pdfUrl: e.pdfUrl || null,
        contentPreview: e.content ? e.content.substring(0, 100) + '...' : null,
      })),
    }));

    // Buscar todos os usuários para referência
    const allUsers = await prisma.user.findMany({
      select: { id: true, email: true, name: true },
    });

    return NextResponse.json({
      success: true,
      totalOrphans: orphanPatients.length,
      orphanPatients: formattedPatients,
      availableUsers: allUsers.map(u => ({ id: u.id, email: u.email, name: u.name })),
    });
  } catch (error) {
    console.error("Erro ao listar órfãos:", error);
    return NextResponse.json({ success: false, message: "Erro interno" }, { status: 500 });
  }
}
