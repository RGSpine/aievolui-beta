import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Carrega `.env` na raiz do repo (como o Next faz no `dev`), sem dependência `dotenv`.
 * Não sobrescreve chaves já presentes em `process.env` (igual ao dotenv padrão).
 */
export function loadEnvFromProjectRoot(): void {
  const path = join(process.cwd(), ".env");
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}
