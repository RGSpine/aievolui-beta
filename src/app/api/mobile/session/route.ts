import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUserFromRequest } from "@/lib/supabase-request";
import { prisma } from "@/lib/prisma";

/**
 * Valida sessão Supabase (cookie ou Bearer) e devolve metadados mínimos do profissional.
 * Usado pelo app mobile após login para confirmar conectividade com o backend.
 */
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await getSupabaseUserFromRequest(request);

    if (error || !user?.email) {
      return NextResponse.json(
        { error: "Não autenticado." },
        { status: 401 }
      );
    }

    const dbUser = await prisma.user.findFirst({
      where: { email: user.email },
      select: {
        id: true,
        email: true,
        name: true,
        profession: true,
        plan: true,
        role: true,
      },
    });

    if (!dbUser) {
      return NextResponse.json(
        { error: "Perfil profissional não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      authUserId: user.id,
      user: dbUser,
    });
  } catch (e) {
    console.error("[api/mobile/session]", e);
    return NextResponse.json(
      { error: "Erro ao validar sessão." },
      { status: 500 }
    );
  }
}
