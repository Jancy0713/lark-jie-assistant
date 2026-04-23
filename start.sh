#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$ROOT_DIR/.env.local"

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

if [[ -z "${FEISHU_APP_ID:-}" ]]; then
  echo "Missing FEISHU_APP_ID"
  exit 1
fi

if [[ -z "${FEISHU_APP_SECRET:-}" ]]; then
  echo "Missing FEISHU_APP_SECRET"
  exit 1
fi

exec node "$ROOT_DIR/app.js"
