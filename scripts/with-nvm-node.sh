#!/usr/bin/env bash
# Garante Node do nvm (>=22, via .nvmrc) antes de executar comandos npm (Cursor, WSL, etc.).
# Uso: bash scripts/with-nvm-node.sh -- comando args...
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Evita conflito com npm global (ex. prefix definido pelo sistema / IDE)
unset npm_config_prefix 2>/dev/null || true
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then
  # shellcheck source=/dev/null
  . "$NVM_DIR/nvm.sh"
fi
cd "$ROOT"
export PATH="$ROOT/node_modules/.bin:$PATH"

if command -v nvm &>/dev/null; then
  nvm use 2>/dev/null || nvm use 22 2>/dev/null || nvm use default 2>/dev/null || true
fi

if ! command -v node &>/dev/null; then
  echo "Node.js não encontrado no PATH após carregar nvm." >&2
  exit 1
fi

MAJOR="$(node -p "parseInt(process.version.slice(1).split('.')[0],10)")"
if (( MAJOR < 22 )); then
  echo "Este projeto requer Node.js >= 22 (atual: $(node -v), which: $(command -v node))." >&2
  echo "Rode: nvm install 22 && nvm use 22  (ou veja README / perfis de terminal)." >&2
  exit 1
fi


if [[ "${1:-}" == "--" ]]; then
  shift
fi

exec "$@"
