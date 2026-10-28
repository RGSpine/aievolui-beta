/**
 * Dispara o monitor e a suite diária de áudio via rotas cron locais.
 * Uso: npx tsx scripts/call-audio-cron-local.ts [port]
 * O CRON_SECRET é lido do .env aqui e nunca ecoado no output.
 */
import { readFileSync } from "node:fs";

const port = process.argv[2] || "3002";

function readCronSecret(): string {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((l) => l.startsWith("CRON_SECRET="));
  if (!line) throw new Error("CRON_SECRET ausente no .env");
  return line.slice("CRON_SECRET=".length).trim().replace(/^["']|["']$/g, "");
}

async function call(path: string) {
  const res = await fetch(`http://localhost:${port}${path}`, {
    headers: { Authorization: `Bearer ${readCronSecret()}` },
  });
  const body = await res.text();
  return { status: res.status, body: body.slice(0, 2500) };
}

async function main() {
  const monitor = await call("/api/cron/evolution-audio-monitor?notify=0");
  console.log("== MONITOR ==\n", monitor.status, monitor.body, "\n");

  const suite = await call("/api/cron/evolution-audio-daily-tests?force=1");
  console.log("== SUITE ==\n", suite.status, suite.body);
}

void main();
