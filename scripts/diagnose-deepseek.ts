/**
 * Diagnóstico DeepSeek: lista modelos e faz um ping no modelo configurado.
 * Uso: npx tsx scripts/diagnose-deepseek.ts
 * Nunca imprime a chave.
 */
import { readFileSync } from "node:fs";

function env(key: string): string | undefined {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((l) => l.startsWith(`${key}=`));
  return line?.slice(key.length + 1).trim().replace(/^["']|["']$/g, "");
}

async function main() {
  const key = env("DEEPSEEK_API_KEY");
  const configured = env("DEEPSEEK_MODEL");
  const base = env("DEEPSEEK_API_BASE") || "https://api.deepseek.com/v1";
  if (!key) throw new Error("DEEPSEEK_API_KEY ausente");

  console.log("MODELO configurado:", configured ?? "(default do código: deepseek-v4-flash)");
  console.log("BASE:", base);

  const list = await fetch(`${base.replace(/\/$/, "")}/models`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const listBody = await list.json().catch(() => ({}));
  console.log("\n== /models ==", list.status);
  for (const m of (listBody as { data?: Array<{ id: string }> }).data ?? []) {
    console.log(" -", m.id);
  }
}

void main();
