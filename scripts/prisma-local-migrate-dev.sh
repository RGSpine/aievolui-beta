#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

MIGRATION_NAME="${1:-local_dev_sync}"

if ! command -v docker >/dev/null 2>&1; then
  echo "Erro: Docker não encontrado no PATH."
  echo "Instale/inicie Docker Desktop (WSL integration) e tente novamente."
  exit 1
fi

echo ">> Subindo Postgres local de desenvolvimento (5434)..."
docker compose -f docker-compose.dev-db.yml up -d

echo ">> Aguardando Postgres responder..."
for i in {1..40}; do
  if docker exec "$(docker ps --filter "publish=5434" --format "{{.ID}}" | head -n1)" pg_isready -U postgres >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5434/aievolui_dev?schema=public"
export DIRECT_URL="postgresql://postgres:postgres@127.0.0.1:5434/aievolui_dev?schema=public"
export SHADOW_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5434/aievolui_shadow?schema=public"

echo ">> Rodando Prisma migrate dev (migration: ${MIGRATION_NAME})..."
npx prisma migrate dev --name "${MIGRATION_NAME}"

echo ">> Gerando Prisma Client..."
npx prisma generate

echo ">> Pronto. Banco local + shadow configurados e migrações aplicadas."
