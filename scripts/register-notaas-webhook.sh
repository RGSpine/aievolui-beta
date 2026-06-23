#!/usr/bin/env bash
# Regista o webhook Notaas apontando para produção AI.Evolui.
# Uso: NOTAAS_API_KEY=ntaas_xxx ./scripts/register-notaas-webhook.sh
set -euo pipefail

API_KEY="${NOTAAS_API_KEY:-}"
WEBHOOK_SECRET="${NOTAAS_WEBHOOK_SECRET:-}"
WEBHOOK_URL="${NOTAAS_WEBHOOK_URL:-https://www.aievolui.com.br/api/fiscal/webhook/notaas}"
BASE="${NOTAAS_API_BASE_URL:-https://platform.notaas.com.br/api/v1}"

if [[ -z "$API_KEY" ]]; then
  echo "Erro: defina NOTAAS_API_KEY (ex.: export NOTAAS_API_KEY=ntaas_...)"
  exit 1
fi

if [[ -z "$WEBHOOK_SECRET" ]]; then
  echo "Erro: defina NOTAAS_WEBHOOK_SECRET (mesmo valor do .env / Vercel)"
  exit 1
fi

payload=$(cat <<EOF
{
  "url": "$WEBHOOK_URL",
  "events": [
    "nfse.issued",
    "nfse.error",
    "nfse.cancelled",
    "nfse.documents_ready"
  ],
  "secret": "$WEBHOOK_SECRET",
  "active": true
}
EOF
)

echo "A registar webhook em $WEBHOOK_URL ..."
curl -sS -X POST "$BASE/webhooks/endpoints" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -d "$payload" | jq . 2>/dev/null || cat

echo ""
echo "Feito. Confirme no painel Notaas → Developers → Webhooks."
