import { NextRequest, NextResponse } from "next/server";
import { dispatchLegacyFreeSunsetEmails } from "@/lib/legacy-free-sunset-dispatch";
import { logger } from "@/lib/logger";

export const maxDuration = 120;

function authorizeCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * Cron: envia e-mail de transição do gratuito legado → Plano Básico pago.
 * Marca `legacyFreeSunsetNoticeSentAt` e inicia janela de 7 dias.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const result = await dispatchLegacyFreeSunsetEmails();
    logger.info("Cron legacy-free-sunset concluído", {
      feature: "api/cron/legacy-free-sunset",
      ...result,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    logger.error("Cron legacy-free-sunset falhou", {
      feature: "api/cron/legacy-free-sunset",
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erro interno." },
      { status: 500 },
    );
  }
}
