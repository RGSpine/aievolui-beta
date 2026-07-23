#!/usr/bin/env bash
# Teste de carga CONTROLADO do rate limit Edge em staging/produção.
#
# AVISO:
#   - Auth: 6 POSTs → o SEU IP pode ficar bloqueado em /login e /api/auth por ~15 min.
#   - Não dispara LLM (não gasta quota de IA).
#   - Produção exige LOADTEST_CONFIRM=YES
#
# Uso:
#   # Preview / staging
#   BASE_URL=https://seu-preview.vercel.app ./scripts/loadtest-edge-ratelimit.sh
#
#   # Produção (bloqueia seu IP de auth por 15 min se o limite Edge estiver ativo)
#   BASE_URL=https://www.aievolui.com.br LOADTEST_CONFIRM=YES ./scripts/loadtest-edge-ratelimit.sh
#
set -euo pipefail

BASE_URL="${BASE_URL:-https://www.aievolui.com.br}"
BASE_URL="${BASE_URL%/}"
CONFIRM="${LOADTEST_CONFIRM:-}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

pass=0
fail=0

log_pass() { echo -e "${GREEN}✓ PASS${NC} $1"; pass=$((pass + 1)); }
log_fail() { echo -e "${RED}✗ FAIL${NC} $1"; fail=$((fail + 1)); }
log_warn() { echo -e "${YELLOW}! WARN${NC} $1"; }

is_prod=false
if [[ "$BASE_URL" == *"aievolui.com.br"* ]] && [[ "$BASE_URL" != *"vercel.app"* ]]; then
  is_prod=true
fi

echo "==> Loadtest Edge Rate Limit"
echo "    BASE_URL=$BASE_URL"
echo "    $(date -Iseconds)"
echo ""

if [[ "$is_prod" == true && "$CONFIRM" != "YES" ]]; then
  echo "Produção detectada. Este script vai:"
  echo "  1) Fazer 6 POSTs em /api/auth/refresh → pode bloquear SEU IP no login por ~15 min"
  echo "  2) Fazer ~105 GETs em /api/health → pode gerar 429 na API geral"
  echo ""
  echo "Para continuar:"
  echo "  BASE_URL=$BASE_URL LOADTEST_CONFIRM=YES ./scripts/loadtest-edge-ratelimit.sh"
  exit 1
fi

if [[ "$is_prod" == true ]]; then
  log_warn "Produção: seu IP pode ficar sem login por ~15 minutos após o teste Auth."
  echo ""
fi

# --- Health prévio ---
echo "--- 0) Health ---"
code=$(curl -sS -o /dev/null -w "%{http_code}" "$BASE_URL/api/health" || echo "000")
if [[ "$code" == "200" || "$code" == "503" ]]; then
  log_pass "GET /api/health → HTTP $code"
else
  log_fail "GET /api/health → HTTP $code (esperado 200 ou 503)"
fi

# --- Auth: 6 POSTs, esperar pelo menos um 429 ---
echo ""
echo "--- 1) Auth (Nível 1: 5 / 15 min) ---"
auth_429=0
auth_codes=()
for i in 1 2 3 4 5 6; do
  c=$(curl -sS -o /dev/null -w "%{http_code}" -X POST \
    -H "Content-Type: application/json" \
    -d '{}' \
    "$BASE_URL/api/auth/refresh" || echo "000")
  auth_codes+=("$c")
  echo "  POST #$i /api/auth/refresh → $c"
  if [[ "$c" == "429" ]]; then
    auth_429=$((auth_429 + 1))
  fi
  sleep 0.15
done

if [[ "$auth_429" -ge 1 ]]; then
  log_pass "Auth rate limit ativo (viu HTTP 429 em ${auth_429}/6)"
else
  log_fail "Auth: nenhum 429 em 6 POSTs (códigos: ${auth_codes[*]}). Edge pode não estar deployada ou Redis fail-open."
fi

# --- API geral: 105 GETs rápidos ---
echo ""
echo "--- 2) API geral (Nível 3: 100 / min) ---"
api_429=0
api_ok=0
for i in $(seq 1 105); do
  c=$(curl -sS -o /dev/null -w "%{http_code}" "$BASE_URL/api/health" || echo "000")
  if [[ "$c" == "429" ]]; then
    api_429=$((api_429 + 1))
  elif [[ "$c" == "200" || "$c" == "503" ]]; then
    api_ok=$((api_ok + 1))
  fi
done
echo "  105 GETs /api/health → ok/outros≈$api_ok  429=$api_429"

if [[ "$api_429" -ge 1 ]]; then
  log_pass "API geral rate limit ativo (viu HTTP 429)"
else
  log_warn "API geral: sem 429 em 105 GETs (limite 100/min pode não ter sido atingido se houver cache/CDN, ou Edge ainda não deployada)."
fi

# --- IA: 1 POST sem auth — espera 401/400/429/503, NÃO 500 por falta de limit ---
echo ""
echo "--- 3) IA smoke (1 POST, sem disparar LLM pesado) ---"
ai_c=$(curl -sS -o /dev/null -w "%{http_code}" -X POST \
  -H "Content-Type: application/json" \
  -d '{}' \
  "$BASE_URL/api/metrics/suggestions" || echo "000")
echo "  POST /api/metrics/suggestions → $ai_c"
if [[ "$ai_c" == "401" || "$ai_c" == "400" || "$ai_c" == "429" || "$ai_c" == "503" || "$ai_c" == "405" ]]; then
  log_pass "IA endpoint respondeu de forma controlada ($ai_c)"
else
  log_warn "IA endpoint HTTP $ai_c (inesperado, mas não falha o loadtest)"
fi

echo ""
echo "--- Resumo ---"
echo -e "Passou: ${GREEN}${pass}${NC}  Falhou: ${RED}${fail}${NC}"
echo ""
echo "Notas:"
echo "  • Se Auth PASS com 429: NÃO tente login neste IP por ~15 min (ou use outra rede/VPN)."
echo "  • Loadtest de IA com 16+ POSTs autenticados gasta quota — não incluído de propósito."
echo "  • Fail-closed (503) só aparece se Redis estiver fora em produção."

if [[ "$fail" -gt 0 ]]; then
  exit 1
fi
exit 0
