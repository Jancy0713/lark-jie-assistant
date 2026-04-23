#!/usr/bin/env bash

set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$APP_DIR/../.." && pwd)"
ENV_FILE="$APP_DIR/.env.local"

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

export BOT_MODE=assistant

if [[ -z "${FEISHU_APP_ID:-}" ]]; then
  echo "Missing FEISHU_APP_ID"
  exit 1
fi

if [[ -z "${FEISHU_APP_SECRET:-}" ]]; then
  echo "Missing FEISHU_APP_SECRET"
  exit 1
fi

exec node "$APP_DIR/app.js"
