#!/usr/bin/env bash
# Tunnel Expo — funciona mesmo com WSL2, mas exige conta Expo (grátis).
set -euo pipefail
cd "$(dirname "$0")/.."

if ! npx expo whoami >/dev/null 2>&1; then
  echo "Conta Expo necessária para --tunnel."
  echo "Rode primeiro (interativo):  npx expo login"
  echo "Depois:                      npm run start:tunnel"
  exit 1
fi

export EXPO_NO_WEB=1
exec npx expo start --tunnel --clear "$@"
