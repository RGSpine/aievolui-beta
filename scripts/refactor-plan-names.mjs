#!/usr/bin/env node
/**
 * Refatoração de nomenclatura de planos (one-shot).
 * Ordem importa: tokens mais longos primeiro.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "dist",
  "coverage",
  ".cursor",
  "agent-transcripts",
]);

const SKIP_FILES = new Set([
  "scripts/refactor-plan-names.mjs",
  "package-lock.json",
]);

const REPLACEMENTS = [
  // Env Stripe (chaves — valores price_id permanecem iguais)
  ["STRIPE_CONSULTORIO_MONTHLY_PRICE_ID", "STRIPE_CONSULTORIO_MONTHLY_PRICE_ID"],
  ["STRIPE_CONSULTORIO_ANNUAL_PRICE_ID", "STRIPE_CONSULTORIO_ANNUAL_PRICE_ID"],
  ["STRIPE_CLINICA_MONTHLY_PRICE_ID", "STRIPE_CLINICA_MONTHLY_PRICE_ID"],
  ["STRIPE_CLINICA_ANNUAL_PRICE_ID", "STRIPE_CLINICA_ANNUAL_PRICE_ID"],
  ["STRIPE_PROFISSIONAL_MONTHLY_PRICE_ID", "STRIPE_PROFISSIONAL_MONTHLY_PRICE_ID"],
  ["STRIPE_PROFISSIONAL_ANNUAL_PRICE_ID", "STRIPE_PROFISSIONAL_ANNUAL_PRICE_ID"],
  ["STRIPE_PREMIUM_MONTHLY_PRICE_ID", "STRIPE_PREMIUM_MONTHLY_PRICE_ID"],
  ["STRIPE_PREMIUM_ANNUAL_PRICE_ID", "STRIPE_PREMIUM_ANNUAL_PRICE_ID"],
  // Enums / tiers (ordem: tokens longos primeiro)
  ["CONSULTORIO", "CONSULTORIO"],
  ["CLINICA", "CLINICA"],
  ['"BASICO"', '"BASICO"'],
  ["'BASICO'", "'BASICO'"],
  ['"PROFISSIONAL"', '"PROFISSIONAL"'],
  ["'PROFISSIONAL'", "'PROFISSIONAL'"],
  ['"PREMIUM"', '"PREMIUM"'],
  ["'PREMIUM'", "'PREMIUM'"],
  ["BASICO_AI_DOCUMENTS_PER_MONTH", "BASICO_AI_DOCUMENTS_PER_MONTH"],
  ["isBasicoPlanForDocumentQuota", "isBasicoPlanForDocumentQuota"],
  ["BASICO_AUDIO_DEFAULT_SECONDS", "BASICO_AUDIO_DEFAULT_SECONDS"],
  ["Plano Básico", "Plano Básico"],
  ["Plano Premiumfissional", "Plano Premiumfissional"],
  ["Plano Premium", "Plano Premium"],
  ["Consultório", "Consultório"],
  ["Clínica", "Clínica"],
  ["Consultorio", "Consultorio"],
  ["Clinica", "Clinica"],
  [">Básico<", ">Básico<"],
  [">Profissional<", ">Profissional<"],
  [">Premium<", ">Premium<"],
  [" plano Básico", " plano Básico"],
  [" plano Premiumfissional", " plano Premiumfissional"],
  [" plano Premium", " plano Premium"],
  ["plano BASICO", "plano BASICO"],
  ["plano PREMIUMFISSIONAL", "plano PREMIUMFISSIONAL"],
  ["plano PREMIUM", "plano PREMIUM"],
  ["Plano BASICO", "Plano BASICO"],
  ["Plano PREMIUMFISSIONAL", "Plano PREMIUMFISSIONAL"],
  ["Plano PREMIUM", "Plano PREMIUM"],
];

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function shouldProcess(file) {
  if (SKIP_FILES.has(path.basename(file))) return false;
  if (file.includes("prisma/migrations/") && file.endsWith(".sql")) return false;
  return /\.(ts|tsx|js|mjs|md|sql|prisma|sh|json)$/.test(file);
}

let changed = 0;
for (const file of walk(ROOT)) {
  if (!shouldProcess(file)) continue;
  let text = fs.readFileSync(file, "utf8");
  const before = text;
  for (const [from, to] of REPLACEMENTS) {
    text = text.split(from).join(to);
  }
  if (text !== before) {
    fs.writeFileSync(file, text);
    changed += 1;
    console.log("updated:", path.relative(ROOT, file));
  }
}
console.log(`\nDone. ${changed} files updated.`);
