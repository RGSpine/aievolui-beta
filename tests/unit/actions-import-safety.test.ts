/**
 * Varredura estática de imports ausentes em Server Actions.
 *
 * Motivação: em 2026-11-17 o commit `5d898fa` removeu `import { z } from "zod"`
 * de `src/app/actions/profile.ts` mantendo `z.object(...)` no módulo. Com
 * `typescript.ignoreBuildErrors` o build passou e as 3 páginas que importam o
 * action quebravam em runtime (`ReferenceError: z is not defined`).
 *
 * Este teste é a rede de segurança textual para a mesma classe de bug: para
 * cada arquivo em `src/app/actions`, se um identificador conhecido
 * (`z.`, `prisma.`, `revalidatePath(`) aparece no código mas nem import
 * estático nem destructuring de `await import()` o traz para o escopo, o
 * teste falha apontando arquivo e linha.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ACTIONS_DIR = path.join(process.cwd(), "src/app/actions");

type Rule = {
  /** Uso do identificador no código (sem contar a linha do import). */
  usage: RegExp;
  /** Import estático do identificador via o módulo esperado. */
  staticImport: RegExp;
  /** Destructuring de `await import("<módulo>")` que contém o identificador. */
  dynamicImport: (source: string) => boolean;
  label: string;
};

const RULES: Rule[] = [
  {
    usage: /(^|[^\w.$])z\.(object|string|number|boolean|array|enum|union|literal|coerce|infer)\b/,
    staticImport: /import\s*\{[^}]*\bz\b[^}]*\}\s*from\s*["']zod["']/,
    dynamicImport: (source) => /\}\s*=\s*await\s+import\(\s*["']zod["']\s*\)/.test(source) && /\bz\b/.test(source),
    label: "zod (`z.`)",
  },
  {
    usage: /(^|[^\w.$])prisma\.\$/,
    staticImport: /import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s*["']@\/lib\/prisma["']/,
    dynamicImport: (source) =>
      /\{\s*([^}]*)\}\s*=\s*await\s+import\(\s*["']@\/lib\/prisma["']\s*\)/.test(source) &&
      /await\s+import\(\s*["']@\/lib\/prisma["']\s*\)/.test(source),
    label: "Prisma (`prisma.`)",
  },
  {
    usage: /(^|[^\w.$])revalidatePath\(/,
    staticImport: /import\s*\{[^}]*\brevalidatePath\b[^}]*\}\s*from\s*["']next\/cache["']/,
    dynamicImport: (source) => /\}\s*=\s*await\s+import\(\s*["']next\/cache["']\s*\)/.test(source),
    label: "revalidatePath (`next/cache`)",
  },
];

function stripImportLines(source: string): string[] {
  return source.split("\n").map((line) => (/^\s*(import|export)\s.*from\s/.test(line) ? "" : line));
}

describe("Server Actions: identificadores usados sem import", () => {
  const files = readdirSync(ACTIONS_DIR).filter((f) => f.endsWith(".ts"));

  it("encontra os arquivos de actions", () => {
    assert.ok(files.length > 0, "nenhum arquivo em src/app/actions");
  });

  for (const file of files) {
    it(`${file}: imports completos`, () => {
      const source = readFileSync(path.join(ACTIONS_DIR, file), "utf8");
      const codeLines = stripImportLines(source);
      const problems: string[] = [];

      for (const rule of RULES) {
        if (rule.staticImport.test(source)) continue;
        if (rule.dynamicImport(source)) continue;
        const lineIndex = codeLines.findIndex((line) => rule.usage.test(line));
        if (lineIndex !== -1) {
          problems.push(`${rule.label} usado sem import (linha ${lineIndex + 1})`);
        }
      }

      assert.deepEqual(problems, [], `${file}: ${problems.join("; ")}`);
    });
  }
});
