/**
 * Saúde produção/staging: CRON_SECRET, kick worker, jobs presos, observabilidade mínima.
 *
 * Env:
 *   E2E_EVOLUTION_BASE_URL  — URL pública (staging/prod)
 *   CRON_SECRET             — Bearer do worker
 *   E2E_STUCK_JOB_MINUTES   — default 30
 *
 * Uso: tsx scripts/check-evolution-audio-production-health.ts
 */

import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import {
  findStuckEvolutionJobs,
  record,
  type StepResult,
} from "./lib/evolution-audio-e2e-helpers";
import { prisma } from "../src/lib/prisma";

async function main() {
  loadEnvFromProjectRoot();
  const steps: StepResult[] = [];
  const base = process.env.E2E_EVOLUTION_BASE_URL?.trim().replace(/\/$/, "");
  const secret = process.env.CRON_SECRET?.trim();
  const staleMin = Number(process.env.E2E_STUCK_JOB_MINUTES || 30);

  console.log("=== Saúde produção — evolução áudio longo ===\n");

  record(
    steps,
    "env-cron-secret",
    !!secret,
    secret ? "CRON_SECRET definida" : "CRON_SECRET ausente — worker kick inoperante em produção",
  );

  if (base && secret) {
    const t0 = Date.now();
    try {
      const res = await fetch(`${base}/api/cron/evolution-jobs`, {
        headers: { Authorization: `Bearer ${secret}` },
        cache: "no-store",
      });
      const body = await res.json().catch(() => ({}));
      record(
        steps,
        "kick-worker-http",
        res.ok,
        `GET ${base}/api/cron/evolution-jobs → ${res.status} processed=${(body as { processed?: number }).processed ?? "?"}`,
        Date.now() - t0,
      );
    } catch (e) {
      record(
        steps,
        "kick-worker-http",
        false,
        e instanceof Error ? e.message : String(e),
      );
    }
  } else {
    record(
      steps,
      "kick-worker-http",
      false,
      "Omitido — defina E2E_EVOLUTION_BASE_URL + CRON_SECRET",
    );
  }

  try {
    const stuck = await findStuckEvolutionJobs(staleMin);
    record(
      steps,
      "stuck-jobs",
      stuck.length === 0,
      stuck.length === 0
        ? `Nenhum job QUEUED/PROCESSING > ${staleMin} min`
        : `${stuck.length} job(s) preso(s): ${stuck.map((j) => j.id.slice(0, 8)).join(", ")}`,
    );
    if (stuck.length > 0) {
      for (const j of stuck) {
        console.log(
          `  · ${j.id} ${j.status} created=${j.createdAt.toISOString()} user=${j.user.email ?? "?"}`,
        );
      }
    }
  } catch (e) {
    record(
      steps,
      "stuck-jobs",
      false,
      e instanceof Error ? e.message : "Prisma indisponível",
    );
  }

  try {
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [queued, processing, succeeded, failed] = await Promise.all([
      prisma.evolutionProcessingJob.count({
        where: { status: "QUEUED", createdAt: { gte: last24h } },
      }),
      prisma.evolutionProcessingJob.count({
        where: { status: "PROCESSING", createdAt: { gte: last24h } },
      }),
      prisma.evolutionProcessingJob.count({
        where: { status: "SUCCEEDED", createdAt: { gte: last24h } },
      }),
      prisma.evolutionProcessingJob.count({
        where: { status: "FAILED", createdAt: { gte: last24h } },
      }),
    ]);
    const failRate =
      succeeded + failed > 0 ? ((failed / (succeeded + failed)) * 100).toFixed(1) : "0";
    record(
      steps,
      "observability-24h",
      true,
      `24h: QUEUED=${queued} PROCESSING=${processing} OK=${succeeded} FAIL=${failed} (taxa falha ${failRate}%)`,
    );
  } catch {
    record(steps, "observability-24h", false, "Métricas 24h indisponíveis (DB)");
  }

  const failed = steps.filter((s) => !s.ok);
  console.log(`\n=== Resumo: ${steps.length - failed.length}/${steps.length} OK ===`);
  if (failed.length > 0) process.exit(1);
}

main().catch((e) => {
  console.error("[FALHA]", e);
  process.exit(1);
});
