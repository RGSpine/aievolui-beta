#!/usr/bin/env node
/**
 * Smoke da API v1 usada pelo app mobile — procura 404 (rota não deployada).
 *
 * Uso:
 *   node scripts/mobile-api-smoke.mjs                              # sem token: espera 401
 *   MOBILE_SMOKE_TOKEN=eyJ... node scripts/mobile-api-smoke.mjs     # com JWT de teste
 *
 * Códigos:
 *   401/403 → rota existe e pede auth (OK)
 *   400/422 → rota existe e validou o body (OK)
 *   200     → rota existe (OK)
 *   404 HTML → NÃO deployada (FALHA)
 */
const BASE = process.env.MOBILE_SMOKE_API ?? "https://www.aievolui.com.br/api/v1";
const TOKEN = process.env.MOBILE_SMOKE_TOKEN?.trim() ?? "";

/** Rotas só de leitura: podem ser sondadas com GET sem efeitos colaterais. */
const READ_ROUTES = [
  "/health",
  "/whoami",
  "/whoami?intent=patient",
  "/me",
  "/plans",
  "/stats",
  "/stats/goals",
  "/support",
  "/patients",
  "/patients/similar?name=teste",
  "/agenda/appointments?from=2026-11-09&to=2026-11-15",
  "/agenda/patients",
  "/agenda/holidays?year=2026",
  "/agenda/google-calendar",
  "/documents/types",
  "/documents/quota",
  "/documents/templates",
  "/finances",
  "/finances/services",
  "/finances/purchases",
  "/finances/recurring",
  "/finances/fiscal-export",
  "/clinical-chat/patients",
  "/clinical-chat/quota",
  "/clinical-chat/recommendations",
  "/patient/home",
  "/patient/map?section=estado",
  "/patient/chat",
  "/patient/vitrine",
  "/patient/profile",
  "/me/fiscal",
];

/** Rotas de escrita: sonda existência com body vazio (validação deve barrar). */
const WRITE_ROUTES = [
  { path: "/patient/signup", body: {} },
  { path: "/patient/check", body: {} },
  { path: "/patient/journal", body: {} },
  { path: "/patient/tasks", body: {} },
  { path: "/patient/share", body: {} },
  { path: "/patient/chat", body: {} },
  { path: "/patient/panorama", body: {} },
  { path: "/patient/profile", body: {} },
  { path: "/evolution/save", body: {} },
  { path: "/agenda/appointments", body: {} },
  { path: "/agenda/intake", body: {} },
  { path: "/agenda/report", body: {} },
  { path: "/documents/generate", body: {} },
  { path: "/documents/revise", body: {} },
  { path: "/finances", body: {} },
  { path: "/finances/services", body: {} },
  { path: "/finances/purchases", body: {} },
  { path: "/documents/templates", body: {} },
];

const headers = { Accept: "application/json" };
if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;

function classify(res) {
  const ct = res.headers.get("content-type") ?? "";
  if (res.status === 404 && !ct.includes("json")) return { ok: false, why: "404 não deployada" };
  if (res.status === 401 || res.status === 403) return { ok: true, why: `${res.status} auth` };
  if (res.status === 400 || res.status === 422 || res.status === 200) {
    return { ok: true, why: `${res.status} ok` };
  }
  if (res.status === 404) return { ok: true, why: "404 json (recurso)" };
  if (res.status >= 500) return { ok: false, why: `${res.status} erro servidor` };
  return { ok: true, why: `${res.status}` };
}

const rows = [];

async function probe(method, path, body) {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: body === undefined ? headers : { ...headers, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    rows.push({ method, path, ...classify(res) });
  } catch (e) {
    rows.push({ method, path, ok: false, why: `rede: ${e.message}` });
  }
}

for (const path of READ_ROUTES) await probe("GET", path);
for (const route of WRITE_ROUTES) await probe("POST", route.path, route.body);

const failures = rows.filter((r) => !r.ok).length;
const w = Math.max(...rows.map((r) => r.path.length));
console.log(`\nAPI smoke — ${BASE}  (${TOKEN ? "com token" : "sem token"})\n`);
for (const r of rows) {
  console.log(`${r.ok ? "✓" : "✗"} ${r.method.padEnd(5)} ${r.path.padEnd(w)}  ${r.why}`);
}
console.log(`\n${rows.length - failures}/${rows.length} OK · ${failures} falha(s)\n`);
process.exit(failures === 0 ? 0 : 1);
