import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { hasAdminRole } from "@/lib/plan-limits";
import { AssignPatientBatchSchema } from "@/lib/api-schemas";
import { logger } from "@/lib/logger";

/**
 * API Route para atribuir pacientes em lote (ou desvincular órfãos).
 *
 * POST /api/admin/assign-patient-batch
 * Body: { assignments: Array<{ patientId: string, userId: string | null }> }
 *
 * Era um GET hardcoded com nomes/e-mails de pacientes reais. Agora exige
 * corpo explícito, valida com Zod, é idempotente e registra auditoria.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return NextResponse.json({ success: false, message: "Não autenticado" }, { status: 401 });
    }

    const adminUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true, role: true },
    });

    if (!adminUser || !hasAdminRole(adminUser.role, authUser.email)) {
      return NextResponse.json({ success: false, message: "Apenas admins" }, { status: 403 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = AssignPatientBatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Dados inválidos.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const results: Array<{ patientId: string; userId: string | null; ok: boolean; reason?: string }> = [];

    for (const item of parsed.data.assignments) {
      const patient = await prisma.patient.findUnique({
        where: { id: item.patientId },
        select: { id: true },
      });
      if (!patient) {
        results.push({ patientId: item.patientId, userId: item.userId, ok: false, reason: "patient_not_found" });
        continue;
      }

      if (item.userId) {
        const targetUser = await prisma.user.findUnique({
          where: { id: item.userId },
          select: { id: true },
        });
        if (!targetUser) {
          results.push({ patientId: item.patientId, userId: item.userId, ok: false, reason: "user_not_found" });
          continue;
        }
      }

      await prisma.patient.update({
        where: { id: item.patientId },
        data: { userId: item.userId },
      });
      results.push({ patientId: item.patientId, userId: item.userId, ok: true });
    }

    const updated = results.filter((r) => r.ok).length;
    logger.info("Admin: assign-patient-batch executado", {
      feature: "api/admin/assign-patient-batch",
      adminUserId: adminUser.id,
      total: results.length,
      updated,
      failed: results.length - updated,
    });

    return NextResponse.json({ success: true, updated, results });
  } catch (error) {
    logger.error("Admin: assign-patient-batch falhou", {
      feature: "api/admin/assign-patient-batch",
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, message: "Erro interno" }, { status: 500 });
  }
}
