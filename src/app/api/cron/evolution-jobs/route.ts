import { NextRequest, NextResponse } from "next/server";
import { failStaleEvolutionProcessingJobs } from "@/lib/evolution-job-stale";
import { logger } from "@/lib/logger";
import {
  claimNextEvolutionProcessingJob,
  processEvolutionJobById,
} from "@/lib/evolution-job-worker";

/**
 * Segment config do Next precisa de literal estático.
 * Em Vercel Hobby o teto efetivo costuma ser 300s.
 */
export const maxDuration = 300;

function authorizeCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * Worker em background (Vercel Cron ou chamada manual com Authorization).
 * GET por convenção do cron da Vercel.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let staleFailed = 0;
  try {
    staleFailed = await failStaleEvolutionProcessingJobs();
    if (staleFailed > 0) {
      logger.warn("Cron evolution-jobs: jobs PROCESSING obsoletos marcados como FAILED", {
        feature: "api/cron/evolution-jobs",
        count: staleFailed,
      });
    }
  } catch (e) {
    logger.error("Cron evolution-jobs: falha ao limpar jobs obsoletos", {
      feature: "api/cron/evolution-jobs",
      error: e instanceof Error ? e.message : String(e),
    });
  }

  const jobId = await claimNextEvolutionProcessingJob();
  if (!jobId) {
    return NextResponse.json({ ok: true, processed: 0, staleFailed });
  }

  await processEvolutionJobById(jobId);
  return NextResponse.json({ ok: true, processed: 1, jobId, staleFailed });
}
