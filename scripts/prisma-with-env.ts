/**
 * Executa o Prisma CLI com DATABASE_URL / DIRECT_URL normalizadas (sslmode, timeouts).
 *
 * Uso: npx tsx scripts/prisma-with-env.ts migrate status
 */
import { spawnSync } from "node:child_process";
import dotenv from "dotenv";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";

dotenv.config();

if (process.env.DATABASE_URL?.trim()) {
  process.env.DATABASE_URL = resolvePrismaDatabaseUrl(process.env.DATABASE_URL);
}
if (process.env.DIRECT_URL?.trim()) {
  process.env.DIRECT_URL = resolvePrismaDirectUrl(process.env.DIRECT_URL);
} else if (process.env.DATABASE_URL?.trim()) {
  // Fallback: migrate usa DIRECT_URL; se ausente, reutiliza DATABASE_URL normalizada.
  process.env.DIRECT_URL = resolvePrismaDirectUrl(process.env.DATABASE_URL);
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Uso: npx tsx scripts/prisma-with-env.ts <comando prisma> [args...]");
  console.error("Ex.: npx tsx scripts/prisma-with-env.ts migrate status");
  process.exit(1);
}

const result = spawnSync("npx", ["prisma", ...args], {
  stdio: "inherit",
  env: process.env,
});

process.exit(result.status ?? 1);
