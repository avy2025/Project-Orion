#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if [[ -z "${DATABASE_URL:-}" && ! -f "$ROOT_DIR/.env" ]]; then
  export DATABASE_URL="postgresql://$(id -un)@127.0.0.1:5432/orion"
fi
export PORT="${PORT:-5000}"
export NODE_ENV=development
export DEV_AUTH_BYPASS=true
export HOST=127.0.0.1
export VITE_HOST=127.0.0.1

if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm is required. Install it with: corepack enable" >&2
  exit 1
fi

pnpm --parallel \
  --filter @workspace/api-server \
  --filter @workspace/figma-design \
  run dev
