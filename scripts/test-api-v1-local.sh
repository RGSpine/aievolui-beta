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

echo "==> /api/v1/patients (esperado 401 sem auth)"
curl -s -o /dev/null -w "HTTP %{http_code}\n" "$BASE/api/v1/patients"

echo "==> POST /api/v1/uploads/sign (esperado 401 sem auth)"
curl -s -o /dev/null -w "HTTP %{http_code}\n" -X POST "$BASE/api/v1/uploads/sign" \
  -H "Content-Type: application/json" \
  -d '{"kind":"audio","contentType":"audio/webm","sizeBytes":1024}'

echo "==> POST /api/v1/uploads/sign body inválido (esperado 401 sem auth — auth antes de validação)"
curl -s -o /dev/null -w "HTTP %{http_code}\n" -X POST "$BASE/api/v1/uploads/sign" \
  -H "Content-Type: application/json" \
  -d '{}'

echo ""
echo "Testes unitários (sem servidor): npm run test:api-v1"
echo ""
echo "Rotas autenticadas: faça login no browser, exporte cookies (Netscape) para cookies.txt e:"
echo "  curl -sf -b cookies.txt $BASE/api/v1/me | jq"
echo "  curl -sf -b cookies.txt $BASE/api/v1/patients | jq"
echo "  curl -sf -X POST -b cookies.txt -H 'Content-Type: application/json' \\"
echo "    -d '{\"kind\":\"audio\",\"contentType\":\"audio/webm\",\"sizeBytes\":1024}' \\"
echo "    $BASE/api/v1/uploads/sign | jq"
echo "  curl -sf -b cookies.txt \"$BASE/api/v1/agenda/appointments?start=2026-06-01T00:00:00.000Z&end=2026-07-01T00:00:00.000Z\" | jq"
