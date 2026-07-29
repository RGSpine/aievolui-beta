/**
 * Suite diária — Consultório Financeiro.
 *
 * Automático:
 * - Vercel Cron → GET /api/cron/finance-daily-tests (04:30 UTC)
 * - Scheduler → instrumentation.ts em `next start`
 *
 * Manual:
 *   npm run test:finance-daily
 *   FINANCE_DAILY_FORCE=1 npm run test:finance-daily
 */

import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { runFinanceDailySuite } from "../src/lib/finance-daily/run-suite";

async function main() {
  loadEnvFromProjectRoot();

  const outcome = await runFinanceDailySuite({
    source: "manual",
    force: process.env.FINANCE_DAILY_FORCE === "1",
  });

  console.log("\n=== Suite diária — Consultório Financeiro ===\n");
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
    console.log(`${icon} [${r.id}] ${r.name}: ${r.detail.slice(0, 200)}`);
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
