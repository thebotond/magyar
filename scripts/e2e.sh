#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PLAYWRIGHT_BROWSERS_PATH="${XDG_CACHE_HOME:-$HOME/.cache}/magyarul/browsers"
MAGYARUL_TEST_DATA=$(mktemp -d)
export MAGYARUL_TEST_DATA MAGYARUL_TUTOR=0 MAGYARUL_SPEECH=0
trap 'rm -rf -- "$MAGYARUL_TEST_DATA"' EXIT
npm --offline --prefix web run e2e
