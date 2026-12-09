#!/usr/bin/env bash
# Lint só dos arquivos alterados — usado pelo gate de CI (`npm run ci`).
#
# Motivação: a baseline do repo já falha no `eslint .` (scripts CJS, skills,
# erros do React Compiler em páginas antigas). Para bloquear regressões sem
# exigir limpeza global, o CI valida lint no diff do próprio PR.
set -euo pipefail

cd "$(dirname "$0")/.."

BASE_REF="${CI_BASE_REF:-origin/main}"

if ! git rev-parse --verify --quiet "$BASE_REF" >/dev/null; then
  echo "lint:changed: ref '$BASE_REF' não encontrada; nada a validar." >&2
  exit 0
fi

ESLINT_BIN="./node_modules/.bin/eslint"
if [ ! -x "$ESLINT_BIN" ]; then
  echo "lint:changed: eslint local ausente (rode 'npm install')." >&2
  exit 1
fi

# Só o que está coberto pelo eslint.config.mjs raiz (o app mobile tem lint próprio).
mapfile -t files < <(
  {
    git diff --name-only --diff-filter=ACMR "$BASE_REF"...HEAD
    git diff --name-only --diff-filter=ACMR
  } | sort -u \
    | grep -E '\.(ts|tsx|js|jsx|mjs|cjs)$' \
    | grep -vE '^(apps/mobile/|\.next/|public/|node_modules/)' \
    | while read -r f; do [ -f "$f" ] && echo "$f"; done || true
)

if [ ${#files[@]} -eq 0 ]; then
  echo "lint:changed: nenhum arquivo TS/JS alterado."
  exit 0
fi

echo "lint:changed: ${#files[@]} arquivo(s) contra '$BASE_REF'."
# `eslint .` já falha na baseline (ver docs/CI-GATES.md): o gate bloqueia
# apenas ERROS. Warnings do diff são listados para visibilidade.
"$ESLINT_BIN" --max-warnings=-1 "${files[@]}"
