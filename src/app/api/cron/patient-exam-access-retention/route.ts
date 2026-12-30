import { NextRequest, NextResponse } from "next/server";
import {
  detectPatientExamAccessAnomalies,
  purgeExpiredPatientExamAccessLogs,
} from "@/lib/patient-exam-access-retention";
import { logger } from "@/lib/logger";

export const maxDuration = 120;

function authorizeCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Vercel Cron diário (`Authorization: Bearer CRON_SECRET`).
 *
 * - Purga `PatientExamAccessLog` além da retenção LGPD (default 5 anos).
 * - Reporta anomalias de acesso (mesma identidade em volume incomum na janela).
 *
 * Query: `?dryRun=1` só relata a retenção; `?windowMinutes=` / `?threshold=`
 * ajustam a detecção de anomalias.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const dryRun = params.get("dryRun") === "1";
  const windowMinutes = Number(params.get("windowMinutes")) || undefined;
  const threshold = Number(params.get("threshold")) || undefined;

  try {
    const [purge, anomalies] = await Promise.all([
      purgeExpiredPatientExamAccessLogs({ dryRun }),
      detectPatientExamAccessAnomalies({ windowMinutes, threshold }),
    ]);

    if (anomalies.length > 0) {
      logger.warn("patient-exam-access-retention: acessos anômalos detectados", {
        feature: "api/cron/patient-exam-access-retention",
        anomalies: anomalies.length,
      });
    }

    return NextResponse.json({ ok: true, purge, anomalies });
  } catch (e) {
    logger.error("Cron patient-exam-access-retention falhou", {
      feature: "api/cron/patient-exam-access-retention",
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erro interno." },
      { status: 500 },
    );
  }
}
