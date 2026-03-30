import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { hasAdminRole } from "@/lib/plan-limits";

/**
 * API Route para atribuir pacientes em lote
 * Atribuições específicas conforme solicitado pelo admin
 * 
 * GET /api/admin/assign-batch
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

    // Buscar IDs dos usuários
    const users = await prisma.user.findMany({
      where: {
        email: {
          in: ['melfg98@gmail.com', 'madupontim@hotmail.com', 'luisaps03@gmail.com']
        }
      },
      select: { id: true, email: true }
    });

    const userMap: Record<string, string> = {};
    users.forEach(u => {
      if (u.email) userMap[u.email] = u.id;
    });

    const results: string[] = [];

    // 1. Vincular Pâmela (dente do siso) → melfg98@gmail.com
    const pamela = await prisma.patient.findFirst({
      where: { name: { contains: 'Pâmela', mode: 'insensitive' } }
    });
    if (pamela && userMap['melfg98@gmail.com']) {
      await prisma.patient.update({
        where: { id: pamela.id },
        data: { userId: userMap['melfg98@gmail.com'] }
      });
      results.push(`✓ Pâmela → melfg98@gmail.com`);
    }

    // 2. Vincular Kaue Simões (composição corporal) → madupontim@hotmail.com
    const kauePatients = await prisma.patient.findMany({
      where: { 
        name: { contains: 'Kaue', mode: 'insensitive' },
        userId: null
      }
    });
    for (const kaue of kauePatients) {
      if (userMap['madupontim@hotmail.com']) {
        await prisma.patient.update({
          where: { id: kaue.id },
          data: { userId: userMap['madupontim@hotmail.com'] }
        });
        results.push(`✓ ${kaue.name} → madupontim@hotmail.com`);
      }
    }

    // 3. Vincular Maria Joana → luisaps03@gmail.com
    const mariaJoana = await prisma.patient.findFirst({
      where: { 
        name: { contains: 'Maria Joana', mode: 'insensitive' },
        userId: null
      }
    });
    if (mariaJoana && userMap['luisaps03@gmail.com']) {
      await prisma.patient.update({
        where: { id: mariaJoana.id },
        data: { userId: userMap['luisaps03@gmail.com'] }
      });
      results.push(`✓ Maria Joana → luisaps03@gmail.com`);
    }

    // Contar órfãos restantes
    const remainingOrphans = await prisma.patient.count({
      where: { userId: null }
    });

    return NextResponse.json({
      success: true,
      message: "Atribuições concluídas",
      results,
      remainingOrphans,
      note: "Os pacientes restantes serão vinculados automaticamente quando o profissional criar uma nova evolução."
    });
  } catch (error) {
    console.error("Erro ao atribuir em lote:", error);
    return NextResponse.json({ success: false, message: "Erro interno" }, { status: 500 });
  }
}
