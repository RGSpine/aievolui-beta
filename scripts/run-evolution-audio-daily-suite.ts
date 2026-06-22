/**
 * Suite diária — delega para o motor interno da aplicação.
 * O loop automático corre via:
 * - Vercel Cron → GET /api/cron/evolution-audio-daily-tests (produção)
 * - Scheduler interno → instrumentation.ts em `next start` (servidor persistente)
 *
 * Uso manual:
 *   npm run test:evolution-audio-daily
 *   EVOLUTION_AUDIO_DAILY_FORCE=1 npm run test:evolution-audio-daily
 */

import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { runEvolutionAudioDailySuite } from "../src/lib/evolution-audio-daily/run-suite";

async function main() {
  loadEnvFromProjectRoot();

  const outcome = await runEvolutionAudioDailySuite({
    source: "manual",
    force: process.env.EVOLUTION_AUDIO_DAILY_FORCE === "1",
  });

  console.log("\n=== Suite diária — áudio evolução ===\n");
  console.log(`Run ID: ${outcome.runId}`);
  console.log(`Env íntegra: ${outcome.envReport.readyForAutoRun ? "sim" : "não"}`);
  if (outcome.envReport.missingRequired.length > 0) {
    console.log(`Faltam: ${outcome.envReport.missingRequired.join(", ")}`);
  }
  if (outcome.skipped) {
    console.log(`Omitida: ${outcome.skipReason ?? "throttle 24h"}`);
    return;
  }

  for (const r of outcome.results) {
    const icon = r.skipped ? "○" : r.ok ? "✓" : "✗";
    console.log(`${icon} [${r.id}] ${r.name}: ${r.detail}`);
  }

  const hardFails = outcome.results.filter((r) => !r.ok && !r.skipped);
  console.log(
    `\n=== Fim: ${outcome.results.filter((r) => r.ok && !r.skipped).length} OK, ${hardFails.length} falha(s) crítica(s) ===`,
  );

  if (hardFails.length > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
