import { NextRequest, NextResponse } from "next/server";
import { runAudioGenerationMonitor } from "@/lib/evolution-audio-monitor";
import { logger } from "@/lib/logger";

export const maxDuration = 120;

function authorizeCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Monitor de geração de áudio (evolução) — roda a cada 6h.
 * Detecta jobs presos, taxa de falha alta e ausência de sucessos,
 * e avisa por e-mail/Telegram (EMAIL_USER, TELEGRAM_BOT_TOKEN).
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const notify = request.nextUrl.searchParams.get("notify") !== "0";

  try {
    const result = await runAudioGenerationMonitor({ notify });
    return NextResponse.json({
      ok: !result.alert,
      alert: result.alert,
      reasons: result.reasons,
      sent: result.sent,
      snapshot: result.snapshot,
    });
  } catch (e) {
    logger.error("Cron evolution-audio-monitor falhou", {
      feature: "api/cron/evolution-audio-monitor",
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erro interno." },
      { status: 500 },
    );
  }
}
