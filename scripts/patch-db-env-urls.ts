/**
 * Atualiza DATABASE_URL e DIRECT_URL no .env com sslmode=require e timeouts.
 * Não altera host, usuário nem senha.
 *
 * Uso: npx tsx scripts/patch-db-env-urls.ts
 */
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";

const envPath = path.join(process.cwd(), ".env");
if (!fs.existsSync(envPath)) {
  console.error("Arquivo .env não encontrado na raiz do projeto.");
  process.exit(1);
}

const original = fs.readFileSync(envPath, "utf8");
const parsed = dotenv.parse(original);

let changed = false;
const updates: Record<string, string> = {};

if (parsed.DATABASE_URL) {
  const next = resolvePrismaDatabaseUrl(parsed.DATABASE_URL);
  if (next !== parsed.DATABASE_URL) {
    updates.DATABASE_URL = next;
    changed = true;
  }
}

if (parsed.DIRECT_URL) {
  const next = resolvePrismaDirectUrl(parsed.DIRECT_URL);
  if (next !== parsed.DIRECT_URL) {
    updates.DIRECT_URL = next;
    changed = true;
  }
} else if (parsed.DATABASE_URL) {
  console.warn(
    "DIRECT_URL ausente — adicione no .env (Session pooler :5432 ou db.[ref].supabase.co).",
  );
}

if (!changed) {
  console.log("DATABASE_URL e DIRECT_URL já estão normalizadas (sslmode/timeouts).");
  process.exit(0);
}

const lines = original.split("\n");
const out = lines.map((line) => {
  for (const [key, value] of Object.entries(updates)) {
    if (line.startsWith(`${key}=`)) {
      const quote = line.includes('"') ? '"' : "";
      return `${key}=${quote}${value}${quote}`;
    }
  }
  if (line.includes("pooler na porta 5432") && line.startsWith("#")) {
    return "# DIRECT_URL: Session pooler :5432 (postgres.[ref]) OU db.[ref].supabase.co — com ?sslmode=require";
  }
  return line;
});

fs.writeFileSync(envPath, out.join("\n"), "utf8");
console.log("✓ .env atualizado:", Object.keys(updates).join(", "));
console.log("  Reinicie o terminal ou rode: npm run db:migrate:status");
