import { NextRequest, NextResponse } from "next/server";
import { runDailyClinicalRecommendations } from "@/lib/clinical-chat/run-daily-clinical-recommendations";
import { logger } from "@/lib/logger";

export const maxDuration = 300;

function authorizeCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * Cron diário: regenera Indicações (PubMed/Perplexity) a partir do Perfil Clínico.
 * Agenda Vercel: 05:00 UTC (~02:00 BRT).
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const result = await runDailyClinicalRecommendations();
    logger.info("Cron clinical-recommendations concluído", {
      feature: "api/cron/clinical-recommendations",
      ...result,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    logger.error("Cron clinical-recommendations falhou", {
      feature: "api/cron/clinical-recommendations",
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erro interno." },
      { status: 500 },
    );
  }
}
