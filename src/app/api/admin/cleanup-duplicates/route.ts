"use server";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { hasAdminRole } from "@/lib/plan-limits";

/**
 * API Route para limpar evoluções duplicadas
 * Remove evoluções sem PDF que têm duplicatas com PDF para o mesmo paciente na mesma data
 * 
 * GET /api/admin/cleanup-duplicates
 */
export async function GET() {
  try {
    // Verificar se é admin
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
    });

    if (!dbUser || !hasAdminRole(dbUser.role, authUser.email)) {
      return NextResponse.json(
        { success: false, message: "Acesso negado. Apenas administradores." },
        { status: 403 }
      );
    }

    // Buscar todas as evoluções agrupadas por paciente
    const allEvolutions = await prisma.evolution.findMany({
      select: {
        id: true,
        patientId: true,
        date: true,
        pdfUrl: true,
        content: true,
        createdAt: true,
      },
      orderBy: { date: "asc" },
    });

    // Agrupar por paciente + data (mesmo dia)
    const grouped: Record<string, typeof allEvolutions> = {};

    for (const evo of allEvolutions) {
      const dateKey = new Date(evo.date).toISOString().split("T")[0]; // YYYY-MM-DD
      const key = `${evo.patientId}__${dateKey}`;

      if (!grouped[key]) {
        grouped[key] = [];
      }
      grouped[key].push(evo);
    }

    // Encontrar duplicatas: mesmo paciente, mesma data, uma com PDF e outra sem
    const toDelete: string[] = [];
    const details: { id: string; patientId: string; date: string; reason: string }[] = [];

    for (const [key, evolutions] of Object.entries(grouped)) {
      if (evolutions.length <= 1) continue; // Sem duplicatas

      const withPdf = evolutions.filter((e) => e.pdfUrl && e.pdfUrl.trim() !== "");
      const withoutPdf = evolutions.filter((e) => !e.pdfUrl || e.pdfUrl.trim() === "");

      // Se há pelo menos uma com PDF e outras sem PDF → deletar as sem PDF
      if (withPdf.length > 0 && withoutPdf.length > 0) {
        for (const evo of withoutPdf) {
          toDelete.push(evo.id);
          details.push({
            id: evo.id,
            patientId: evo.patientId,
            date: new Date(evo.date).toISOString().split("T")[0],
            reason: "Duplicata sem PDF (existe versão com PDF para mesma data)",
          });
        }
      }
    }

    if (toDelete.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Nenhuma duplicata encontrada. Banco de dados limpo!",
        deleted: 0,
        details: [],
      });
    }

    // Deletar as duplicatas
    const deleteResult = await prisma.evolution.deleteMany({
      where: {
        id: { in: toDelete },
      },
    });

    return NextResponse.json({
      success: true,
      message: `${deleteResult.count} evolução(ões) duplicada(s) removida(s) com sucesso.`,
      deleted: deleteResult.count,
      details,
    });
  } catch (error) {
    console.error("Erro na limpeza de duplicatas:", error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Erro interno do servidor",
      },
      { status: 500 }
    );
  }
}
