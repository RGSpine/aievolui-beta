#!/usr/bin/env bash
# Android + USB: encaminha localhost:8081 do celular → Metro no WSL (mais estável que Wi‑Fi/portproxy).
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v adb >/dev/null 2>&1; then
  echo "adb não encontrado. Instale Android platform-tools ou use npm run start:tunnel"
  exit 1
fi

if ! adb devices | grep -q "device$"; then
  echo "Nenhum dispositivo Android com USB debugging conectado."
  echo "Ative Depuração USB e aceite a autorização no celular."
  adb devices
  exit 1
fi

adb reverse tcp:8081 tcp:8081
echo "✓ adb reverse tcp:8081 → Metro no WSL"
echo "  No Expo Go, use: exp://localhost:8081"
echo "  (ou escaneie o QR após o Metro subir — deve mostrar localhost)"
echo ""

export REACT_NATIVE_PACKAGER_HOSTNAME="localhost"
export EXPO_NO_WEB=1
exec npx expo start --localhost --clear "$@"
