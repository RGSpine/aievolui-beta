import { NextRequest, NextResponse } from "next/server";
import { runJournalEmbeddingBackfill } from "@/lib/b2c/journal-embedding";
import { logger } from "@/lib/logger";

export const maxDuration = 300;

function authorizeCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * Rede de segurança do embedding de relatos: cobre registros anteriores à
 * escrita on-demand e retenta falhas recentes. Idempotente (só `embedding IS NULL`).
 * Limite por execução para caber em 300s; o cron roda diariamente.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const result = await runJournalEmbeddingBackfill({
      batchSize: 32,
      maxRows: 500,
      apply: true,
    });
    logger.info("Cron backfill-journal-embeddings", {
      feature: "api/cron/backfill-journal-embeddings",
      ...result,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logger.error("Cron backfill-journal-embeddings falhou", {
      feature: "api/cron/backfill-journal-embeddings",
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
