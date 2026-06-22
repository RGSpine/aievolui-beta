#!/usr/bin/env bash
# Loop legado — preferir o scheduler interno (next start) ou Vercel Cron.
# Mantido para debug local: npm run test:evolution-audio-daily:loop

set -euo pipefail
cd "$(dirname "$0")/.."

INTERVAL_SEC="${EVOLUTION_AUDIO_DAILY_INTERVAL_SEC:-86400}"

echo "[evolution-audio-daily-loop] Intervalo: ${INTERVAL_SEC}s"
echo "[evolution-audio-daily-loop] Em produção use Vercel Cron (/api/cron/evolution-audio-daily-tests)"
echo "[evolution-audio-daily-loop] Em self-hosted use next start (scheduler automático)"

while true; do
  echo ""
  echo "=== $(date -Iseconds) — Início suite diária ==="
  if npm run test:evolution-audio-daily; then
    echo "[evolution-audio-daily-loop] Suite OK"
  else
    echo "[evolution-audio-daily-loop] Suite FALHOU" >&2
  fi
  echo "[evolution-audio-daily-loop] A dormir ${INTERVAL_SEC}s…"
  sleep "$INTERVAL_SEC"
done
