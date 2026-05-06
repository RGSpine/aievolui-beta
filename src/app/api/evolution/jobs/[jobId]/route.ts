import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";

type RouteParams = {
  params: Promise<{ jobId: string }>;
};

/** Somente leitura de estado/resultado; o processamento corre no worker `/api/cron/evolution-jobs`. */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const { jobId } = await params;
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const dbUser = await prisma.user.findFirst({
      where: { OR: [{ authUserId: authUser.id }, { email: authUser.email }] },
      select: { id: true },
    });
    if (!dbUser?.id) {
      return NextResponse.json({ error: "Utilizador não encontrado." }, { status: 404 });
    }

    const row = await prisma.evolutionProcessingJob.findFirst({
      where: { id: jobId, userId: dbUser.id },
      select: {
        status: true,
        resultData: true,
        errorMessage: true,
        finishedAt: true,
        startedAt: true,
        createdAt: true,
      },
    });

    if (!row) {
      return NextResponse.json({ error: "Job não encontrado." }, { status: 404 });
    }

    if (row.status === "SUCCEEDED") {
      return NextResponse.json({
        status: row.status,
        result: row.resultData,
        finishedAt: row.finishedAt,
      });
    }

    if (row.status === "FAILED") {
      return NextResponse.json({
        status: row.status,
        error: row.errorMessage || "Falha ao processar áudio.",
        finishedAt: row.finishedAt,
      });
    }

    return NextResponse.json({
      status: row.status,
      startedAt: row.startedAt,
      createdAt: row.createdAt,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Erro ao consultar job.",
      },
      { status: 500 },
    );
  }
}
