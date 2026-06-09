#!/usr/bin/env bash
# Testes locais da API v1 (Fase 0). Requer: npm run dev + variáveis .env
set -euo pipefail

BASE="${1:-http://localhost:3000}"

echo "==> Health público"
curl -sf "$BASE/api/v1/health" | head -c 500
echo -e "\n"

echo "==> Tipos de documento (público)"
curl -sf "$BASE/api/v1/documents/types" | head -c 500
echo -e "\n"

echo "==> /api/v1/me (esperado 401 sem auth)"
curl -s -o /dev/null -w "HTTP %{http_code}\n" "$BASE/api/v1/me"

echo ""
echo "Rotas autenticadas: faça login no browser, exporte cookies (Netscape) para cookies.txt e:"
echo "  curl -sf -b cookies.txt $BASE/api/v1/me | jq"
echo "  curl -sf -b cookies.txt $BASE/api/v1/patients | jq"
echo "  curl -sf -b cookies.txt \"$BASE/api/v1/agenda/appointments?start=2026-06-01T00:00:00.000Z&end=2026-07-01T00:00:00.000Z\" | jq"
