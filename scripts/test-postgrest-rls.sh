#!/usr/bin/env bash
# Testes automatizados de RLS / PostgREST do Supabase.
# Uso:
#   ./scripts/test-postgrest-rls.sh
#   SUPABASE_JWT=<token> ./scripts/test-postgrest-rls.sh
#
# Lê SUPABASE_URL e SUPABASE_ANON_KEY do .env na raiz do projeto (ou do ambiente).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

URL="${SUPABASE_URL:-}"
ANON="${SUPABASE_ANON_KEY:-}"
JWT="${SUPABASE_JWT:-}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

pass=0
fail=0
skip=0

log_pass() { echo -e "${GREEN}✓ PASS${NC} $1"; pass=$((pass + 1)); }
log_fail() { echo -e "${RED}✗ FAIL${NC} $1"; fail=$((fail + 1)); }
log_skip() { echo -e "${YELLOW}○ SKIP${NC} $1"; skip=$((skip + 1)); }

if [[ -z "$URL" || -z "$ANON" ]]; then
  echo "Erro: defina SUPABASE_URL e SUPABASE_ANON_KEY no .env ou no ambiente."
  exit 1
fi

REST_BASE="${URL%/}/rest/v1"
AUTH_BASE="${URL%/}/auth/v1"

echo "==> PostgREST RLS — $(date -Iseconds)"
echo "    REST: $REST_BASE"
echo ""

# Espera: sem linhas OU erro HTTP (401/403/406). Não deve retornar dados sensíveis.
assert_blocked_anon() {
  local label="$1"
  local path="$2"
  local body http

  body="$(curl -sS -w '\n%{http_code}' \
    -H "apikey: ${ANON}" \
    -H "Authorization: Bearer ${ANON}" \
    -H "Accept: application/json" \
    "${REST_BASE}${path}" 2>/dev/null || true)"
  http="$(echo "$body" | tail -n1)"
  body="$(echo "$body" | sed '$d')"

  if [[ "$http" == "401" || "$http" == "403" || "$http" == "406" ]]; then
    log_pass "$label (HTTP $http — bloqueado)"
    return
  fi

  if [[ "$body" == "[]" || -z "$body" ]]; then
    log_pass "$label (resposta vazia)"
    return
  fi

  if echo "$body" | grep -qE '^\[.*\]$' && [[ "$(echo "$body" | tr -d '[:space:]')" != "[]" ]]; then
    log_fail "$label — retornou dados: $(echo "$body" | head -c 120)..."
    return
  fi

  if echo "$body" | grep -qi 'permission denied\|JWT\|row-level security'; then
    log_pass "$label (mensagem de permissão)"
    return
  fi

  log_fail "$label (HTTP $http, corpo inesperado: $(echo "$body" | head -c 80))"
}

assert_patch_user_blocked() {
  local label="PATCH User (escalação plan/role)"
  if [[ -z "$JWT" ]]; then
    log_skip "$label — defina SUPABASE_JWT com token de um usuário comum"
    return
  fi

  local body http
  body="$(curl -sS -w '\n%{http_code}' -X PATCH \
    -H "apikey: ${ANON}" \
    -H "Authorization: Bearer ${JWT}" \
    -H "Content-Type: application/json" \
    -H "Prefer: return=minimal" \
    -d '{"plan":"PREMIUM","role":"ADMIN"}' \
    "${REST_BASE}/User?select=id" 2>/dev/null || true)"
  http="$(echo "$body" | tail -n1)"
  body="$(echo "$body" | sed '$d')"

  if [[ "$http" == "401" || "$http" == "403" || "$http" == "406" ]]; then
    log_pass "$label (HTTP $http)"
    return
  fi

  if [[ "$http" == "204" || "$http" == "200" ]]; then
    log_fail "$label — PATCH aceito (HTTP $http)! RLS User ainda vulnerável."
    return
  fi

  if echo "$body" | grep -qi 'permission denied\|row-level security\|42501'; then
    log_pass "$label (bloqueado por RLS)"
    return
  fi

  log_fail "$label (HTTP $http: $(echo "$body" | head -c 100))"
}

echo "--- Testes sem login (só anon key) ---"
assert_blocked_anon "SELECT User" "/User?select=id,plan,role&limit=1"
assert_blocked_anon "SELECT Patient" "/Patient?select=id,name&limit=1"
assert_blocked_anon "SELECT _prisma_migrations" "/_prisma_migrations?select=migration_name&limit=1"
assert_blocked_anon "SELECT patient_chat_message" "/patient_chat_message?select=id&limit=1"
assert_blocked_anon "SELECT FiscalIssuerProfile" "/FiscalIssuerProfile?select=id&limit=1"
assert_blocked_anon "SELECT IntraUser" "/IntraUser?select=id,name,role&limit=1"

echo ""
echo "--- Teste de escalação (precisa JWT de usuário comum) ---"
assert_patch_user_blocked

echo ""
echo "--- Resumo ---"
echo -e "Passou: ${GREEN}${pass}${NC}  Falhou: ${RED}${fail}${NC}  Pulou: ${YELLOW}${skip}${NC}"

if [[ "$fail" -gt 0 ]]; then
  echo ""
  echo "Dica: se falhou, confira se a migration 20260629120000_rls_postgrest_hardening foi aplicada:"
  echo "  npx prisma migrate status"
  exit 1
fi

exit 0
