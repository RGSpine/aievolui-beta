// Recupera arquivos não commitados a partir do Histórico Local do Cursor.
// Uso: node scripts/recover-from-local-history.mjs [--apply]
// Sem --apply: dry-run (só relatório). Com --apply: escreve os arquivos.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const PROJECT = "/home/spine/spine_labs/aievolui-beta";
const HISTORY = path.join(os.homedir(), ".cursor-server/data/User/History");
const COMMIT_TIME_MS = 1783907809 * 1000; // 91864bb
const APPLY = process.argv.includes("--apply");

function headContent(rel) {
  try {
    return execFileSync("git", ["show", `HEAD:${rel}`], {
      cwd: PROJECT,
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return null; // não rastreado no HEAD
  }
}

const latestByResource = new Map(); // rel -> { snapshot, ts }

for (const dir of fs.readdirSync(HISTORY)) {
  const folder = path.join(HISTORY, dir);
  const entriesPath = path.join(folder, "entries.json");
  if (!fs.existsSync(entriesPath)) continue;
  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(entriesPath, "utf8"));
  } catch {
    continue;
  }
  const resource = meta.resource || "";
  let abs = "";
  try {
    abs = decodeURIComponent(new URL(resource).pathname);
  } catch {
    continue;
  }
  if (!abs.startsWith(PROJECT + "/")) continue;
  const rel = abs.slice(PROJECT.length + 1);
  if (rel.startsWith("node_modules/")) continue;
  const entries = Array.isArray(meta.entries) ? meta.entries : [];
  if (entries.length === 0) continue;
  let best = null;
  for (const e of entries) {
    if (!e || !e.id) continue;
    const ts = Number(e.timestamp) || 0;
    if (!best || ts > best.ts) best = { ts, id: e.id };
  }
  if (!best) continue;
  const snapshot = path.join(folder, best.id);
  if (!fs.existsSync(snapshot)) continue;
  const prev = latestByResource.get(rel);
  if (!prev || best.ts > prev.ts) latestByResource.set(rel, { snapshot, ts: best.ts });
}

const toRestore = [];
const skipped = [];

for (const [rel, info] of latestByResource) {
  const snap = fs.readFileSync(info.snapshot);
  const head = headContent(rel);
  if (head === null) {
    toRestore.push({ rel, info, reason: "NOVO (não rastreado no HEAD)" });
    continue;
  }
  if (Buffer.compare(snap, head) === 0) {
    skipped.push({ rel, reason: "igual ao HEAD" });
    continue;
  }
  if (info.ts > COMMIT_TIME_MS) {
    toRestore.push({ rel, info, reason: "edição não commitada (mais nova que 91864bb)" });
  } else {
    skipped.push({ rel, reason: "difere do HEAD mas é anterior ao commit (stale) — mantém HEAD" });
  }
}

toRestore.sort((a, b) => a.rel.localeCompare(b.rel));
console.log(`\n=== CANDIDATOS A RESTAURAR: ${toRestore.length} ===`);
for (const r of toRestore) {
  const when = new Date(r.info.ts).toISOString();
  console.log(`  [${r.reason}] ${r.rel}  (${when})`);
}
console.log(`\n=== IGNORADOS (stale/igual): ${skipped.length} ===`);
const staleOnly = skipped.filter((s) => s.reason.includes("stale"));
for (const s of staleOnly) console.log(`  [stale] ${s.rel}`);

if (APPLY) {
  let written = 0;
  for (const r of toRestore) {
    const dest = path.join(PROJECT, r.rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(r.info.snapshot, dest);
    written++;
  }
  console.log(`\n✅ Restaurados ${written} arquivos do histórico local.`);
} else {
  console.log(`\n(DRY-RUN — nada foi escrito. Rode com --apply para restaurar.)`);
}
