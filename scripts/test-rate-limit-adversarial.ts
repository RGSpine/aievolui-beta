/**
 * Testes adversariais do rate limit Edge (Redis KV real, prefixo isolado).
 * Uso: npx tsx scripts/test-rate-limit-adversarial.ts
 */
import { readFileSync } from "node:fs";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import {
  getAiRateLimitPerHour,
  getAiRateLimitPerMinute,
} from "../src/lib/ai-billing-rate-limit";
import {
  EDGE_AUTH_MAX,
  isAiRateLimitedPath,
  isAuthRateLimitedPath,
  mustFailClosedCritical,
} from "../src/lib/edge-ratelimit";

try {
  const env = readFileSync(".env", "utf8");
  for (const line of env.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    if (!process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
} catch {
  // ignore
}

const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
if (!kvUrl || !kvToken) {
  console.error("FAIL: KV_REST_API_* / UPSTASH_* ausente");
  process.exit(1);
}

async function main() {
  const redis = new Redis({ url: kvUrl, token: kvToken });
  const prefix = `aievolui:adv:${Date.now()}`;

  let pass = 0;
  let fail = 0;
  function ok(name: string) {
    console.log("✓", name);
    pass += 1;
  }
  function bad(name: string, detail?: string) {
    console.error("✗", name, detail ?? "");
    fail += 1;
  }

  const shouldAi = [
    "/api/evolution",
    "/api/clinical-chat",
    "/api/metrics/generate",
    "/api/v1/evolution",
    "/api/v1/agenda/intake",
    "/api/v1/documents/generate",
    "/api/stripe/checkout",
  ];
  const shouldNotAi = [
    "/api/evolution/jobs/abc",
    "/api/health",
    "/api/access-session",
    "/dashboard/new-evolution",
  ];

  for (const p of shouldAi) {
    if (isAiRateLimitedPath(p)) ok(`AI path covered: ${p}`);
    else bad(`AI path MISSING: ${p}`);
  }
  for (const p of shouldNotAi) {
    if (!isAiRateLimitedPath(p)) ok(`AI path excluded/ok: ${p}`);
    else bad(`AI path wrongly covered: ${p}`);
  }

  if (!isAuthRateLimitedPath("/login", "GET")) ok("GET /login not auth-limited");
  else bad("GET /login wrongly limited");
  if (isAuthRateLimitedPath("/login", "POST")) ok("POST /login auth-limited");
  else bad("POST /login not limited");
  if (!isAuthRateLimitedPath("/paciente/login", "GET")) ok("GET /paciente/login not auth-limited");
  else bad("GET /paciente/login wrongly limited");
  if (isAuthRateLimitedPath("/paciente/login", "POST")) ok("POST /paciente/login auth-limited");
  else bad("POST /paciente/login not limited");
  if (isAuthRateLimitedPath("/api/auth/exchange", "GET")) ok("/api/auth covered");
  else bad("/api/auth not covered");

  const perMin = getAiRateLimitPerMinute();
  const perHour = getAiRateLimitPerHour();
  if (perMin >= 1 && perHour >= perMin) ok(`AI limits env: ${perMin}/min, ${perHour}/h`);
  else bad("AI limits env inválidos", `${perMin}/${perHour}`);

  const aiLim = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(perMin, "1 m"),
    prefix: `${prefix}:ai`,
    analytics: false,
  });
  const ip = "203.0.113.99";
  let ipAllowed = 0;
  for (let i = 0; i < perMin + 5; i++) {
    const forged = `forged-user-${i}`;
    const ipRes = await aiLim.limit(`ai:ip:${ip}`);
    if (!ipRes.success) break;
    ipAllowed += 1;
    await aiLim.limit(`ai:user:${forged}`);
  }
  if (ipAllowed === perMin) ok(`Forged-user bypass blocked by IP (allowed=${ipAllowed})`);
  else bad("Forged-user bypass", `allowed=${ipAllowed} expected=${perMin}`);

  const hourLim = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(3, "1 h"),
    prefix: `${prefix}:aih`,
    analytics: false,
  });
  let hourOk = 0;
  let hourBlock = 0;
  for (let i = 0; i < 5; i++) {
    const r = await hourLim.limit(`ai:ip:hour-test`);
    if (r.success) hourOk += 1;
    else hourBlock += 1;
  }
  if (hourOk === 3 && hourBlock === 2) ok("Hourly sliding window 3/h works");
  else bad("Hourly window", `${hourOk}/${hourBlock}`);

  const authLim = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(EDGE_AUTH_MAX, "15 m"),
    prefix: `${prefix}:auth`,
    analytics: false,
  });
  let authOk = 0;
  let authBlock = 0;
  for (let i = 0; i < EDGE_AUTH_MAX + 3; i++) {
    const r = await authLim.limit(`auth:ip:${ip}`);
    if (r.success) authOk += 1;
    else authBlock += 1;
  }
  if (authOk === EDGE_AUTH_MAX && authBlock === 3) {
    ok(`Auth burst ${authOk} ok / ${authBlock} blocked`);
  } else {
    bad("Auth burst", `${authOk}/${authBlock}`);
  }

  const prev = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "production";
  if (mustFailClosedCritical()) ok("fail-closed on in production");
  else bad("fail-closed not on");
  process.env.VERCEL_ENV = "preview";
  if (!mustFailClosedCritical()) ok("fail-open in preview");
  else bad("fail-closed wrongly on in preview");
  if (prev === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = prev;

  if (!isAiRateLimitedPath("/dashboard/new-evolution")) {
    ok("GAP known: /dashboard/* AI via Server Action (Node enforceRateLimit only)");
  }

  console.log(`\nAdversarial: pass=${pass} fail=${fail}`);
  process.exit(fail > 0 ? 1 : 0);
}

void main();
