#!/usr/bin/env bash
# Smoke test do rate limit Edge contra KV/Upstash real.
# Uso: ./scripts/test-edge-ratelimit-kv.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

URL="${KV_REST_API_URL:-${UPSTASH_REDIS_REST_URL:-}}"
TOKEN="${KV_REST_API_TOKEN:-${UPSTASH_REDIS_REST_TOKEN:-}}"

if [[ -z "$URL" || -z "$TOKEN" ]]; then
  echo "SKIP: KV_REST_API_* (ou UPSTASH_*) ausente — não dá para testar Redis."
  exit 0
fi

echo "==> Unit tests (classificação de rotas / IP / JWT cookie)"
npx tsx --test src/lib/edge-ratelimit.test.ts

echo ""
echo "==> Smoke Redis KV (PING + limite artificial)"
npx tsx - <<'TS'
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
if (!url || !token) {
  console.log("SKIP redis smoke");
  process.exit(0);
}

const redis = new Redis({ url, token });
const pong = await redis.ping();
if (pong !== "PONG") {
  console.error("FAIL: ping != PONG", pong);
  process.exit(1);
}
console.log("✓ Redis PING = PONG");

const limiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(3, "1 m"),
  prefix: `aievolui:test:edge:${Date.now()}`,
  analytics: false,
});

const id = `smoke:${Math.random().toString(36).slice(2)}`;
let allowed = 0;
let blocked = 0;
for (let i = 0; i < 5; i++) {
  const r = await limiter.limit(id);
  if (r.success) allowed++;
  else blocked++;
}
if (allowed !== 3 || blocked !== 2) {
  console.error(`FAIL: expected 3 allowed + 2 blocked, got ${allowed}/${blocked}`);
  process.exit(1);
}
console.log("✓ Sliding window 3/min: 3 allowed, 2 blocked");
console.log("OK");
TS
