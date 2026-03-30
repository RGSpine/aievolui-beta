import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { hasAdminRole } from "@/lib/plan-limits";

/**
 * API de diagnóstico para verificar tags e clinicalMeta
 * 
 * GET /api/admin/debug-tags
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

    if (!currentUser) {
      return NextResponse.json({ success: false, message: "Usuário não encontrado" }, { status: 404 });
    }

    if (!hasAdminRole(currentUser.role, authUser.email)) {
      return NextResponse.json({ success: false, message: "Acesso negado. Apenas administradores." }, { status: 403 });
    }

    // 1. Todas as evoluções com tags (não vazias) — apenas para diagnóstico admin
    const evolutionsWithTags = await prisma.evolution.findMany({
      where: {
        OR: [
          { tags: { isEmpty: false } },
          { clinicalMeta: { not: Prisma.DbNull } }
        ]
      },
      select: {
        id: true,
        tags: true,
        clinicalMeta: true,
        patient: {
          select: {
            id: true,
            name: true,
            userId: true,
            user: {
              select: { email: true }
            }
          }
        }
      }
    });

    // 2. Evoluções do usuário atual (via pacientes)
    const myEvolutionsWithTags = await prisma.evolution.findMany({
      where: {
        patient: { userId: currentUser.id },
        OR: [
          { tags: { isEmpty: false } },
          { clinicalMeta: { not: Prisma.DbNull } }
        ]
      },
      select: {
        id: true,
        tags: true,
        clinicalMeta: true,
        patient: { select: { name: true } }
      }
    });

    // 3. Contar pacientes do usuário
    const myPatients = await prisma.patient.count({
      where: { userId: currentUser.id }
    });

    // 4. Contar evoluções dos meus pacientes
    const myEvolutions = await prisma.evolution.count({
      where: { patient: { userId: currentUser.id } }
    });

    return NextResponse.json({
      success: true,
      currentUser: {
        id: currentUser.id,
        email: currentUser.email,
        role: currentUser.role
      },
      stats: {
        myPatients,
        myEvolutions,
        totalEvolutionsWithTags: evolutionsWithTags.length,
        myEvolutionsWithTags: myEvolutionsWithTags.length
      },
      allEvolutionsWithTags: evolutionsWithTags.map(e => ({
        id: e.id,
        tags: e.tags,
        hasClinicalMeta: !!e.clinicalMeta,
        patientName: e.patient?.name,
        patientUserId: e.patient?.userId,
        patientOwnerEmail: e.patient?.user?.email || 'ÓRFÃO'
      })),
      myEvolutionsWithTags: myEvolutionsWithTags.map(e => ({
        id: e.id,
        tags: e.tags,
        hasClinicalMeta: !!e.clinicalMeta,
        patientName: e.patient?.name
      }))
    });
  } catch (error) {
    console.error("Erro no debug:", error);
    return NextResponse.json({ success: false, message: "Erro interno" }, { status: 500 });
  }
}
