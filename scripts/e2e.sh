#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PLAYWRIGHT_BROWSERS_PATH="${XDG_CACHE_HOME:-$HOME/.cache}/magyarul/browsers"
MAGYARUL_TEST_DATA=$(mktemp -d)
export MAGYARUL_TEST_DATA MAGYARUL_TUTOR=0 MAGYARUL_SPEECH=0
trap 'rm -rf -- "$MAGYARUL_TEST_DATA"' EXIT
export MAGYARUL_TEST_SECRET=$(python3 -c 'import secrets;print(secrets.token_urlsafe(24))')
MAGYARUL_DATA_DIR="$MAGYARUL_TEST_DATA" .venv/bin/python -c 'from api.access import save_password,database,os;save_password(database().parent,os.environ["MAGYARUL_TEST_SECRET"])'
npm --offline --prefix web run e2e
