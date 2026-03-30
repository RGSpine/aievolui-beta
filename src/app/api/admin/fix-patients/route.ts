import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { fixPatientOwnershipSmart } from "@/app/actions/stats";
import { hasAdminRole } from "@/lib/plan-limits";

/**
 * API Route para corrigir a propriedade dos pacientes
 * Apenas admins podem executar
 *
 * GET /api/admin/fix-patients
 */
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return NextResponse.json({ success: false, message: "Não autenticado" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: { id: true, role: true },
    });

    if (!dbUser || !hasAdminRole(dbUser.role, authUser.email)) {
      return NextResponse.json({ success: false, message: "Acesso negado. Apenas administradores." }, { status: 403 });
    }

    const result = await fixPatientOwnershipSmart();
    
    if (result.success) {
      return NextResponse.json(result, { status: 200 });
    } else {
      return NextResponse.json(result, { status: 403 });
    }
  } catch (error) {
    console.error("Erro na API fix-patients:", error);
    return NextResponse.json(
      { success: false, message: "Erro interno do servidor" },
      { status: 500 }
    );
  }
}
