import { NextRequest, NextResponse } from "next/server";
import { runMarketplaceYieldJob } from "@/lib/marketplace/marketplace-sync";
import { logger } from "@/lib/logger";

export const maxDuration = 300;

function authorizeCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * Gera grade de ociosidade, bloqueia agenda B2B, grava PostGIS e liga yieldActive.
 * Vercel Cron: GET com Authorization Bearer CRON_SECRET.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const summary = await runMarketplaceYieldJob();
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    logger.error("Cron marketplace-yield falhou", {
      feature: "api/cron/marketplace-yield",
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro interno." },
      { status: 500 },
    );
  }
}
