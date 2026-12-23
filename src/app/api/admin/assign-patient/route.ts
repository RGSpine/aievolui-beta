import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { hasAdminRole } from "@/lib/plan-limits";
import { AssignPatientSchema } from "@/lib/api-schemas";
import { logger } from "@/lib/logger";

/**
 * API Route para atribuir um paciente a um usuário
 * 
 * POST /api/admin/assign-patient
 * Body: { patientId: string, userId: string }
 */
export async function POST(request: Request) {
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

    const rawBody = await request.json().catch(() => null);
    const parsed = AssignPatientSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Dados inválidos.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const { patientId, userId } = parsed.data;

    // Buscar paciente
    const patient = await prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true, name: true },
    });

    if (!patient) {
      return NextResponse.json({ success: false, message: "Paciente não encontrado" }, { status: 404 });
    }

    // Se userId for null ou vazio, desvincular
    if (!userId) {
      await prisma.patient.update({
        where: { id: patientId },
        data: { userId: null },
      });
      logger.info("Admin: assign-patient (desvínculo)", {
        feature: "api/admin/assign-patient",
        adminUserId: adminUser.id,
        patientId,
      });
      return NextResponse.json({ 
        success: true, 
        message: `Paciente "${patient.name}" desvinculado` 
      });
    }

    // Verificar se usuário existe
    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!targetUser) {
      return NextResponse.json({ success: false, message: "Usuário não encontrado" }, { status: 404 });
    }

    // Atribuir paciente ao usuário
    await prisma.patient.update({
      where: { id: patientId },
      data: { userId: userId },
    });

    logger.info("Admin: assign-patient (vínculo)", {
      feature: "api/admin/assign-patient",
      adminUserId: adminUser.id,
      patientId,
      targetUserId: targetUser.id,
    });

    return NextResponse.json({ 
      success: true, 
      message: `Paciente "${patient.name}" atribuído a ${targetUser.email}` 
    });
  } catch (error) {
    console.error("Erro ao atribuir paciente:", error);
    return NextResponse.json({ success: false, message: "Erro interno" }, { status: 500 });
  }
}
