#!/usr/bin/env bash
# A disposable household and a dedicated port. Requires idle GPUs and provisioned assets.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
export PLAYWRIGHT_BROWSERS_PATH="${XDG_CACHE_HOME:-$HOME/.cache}/magyarul/browsers"
export MAGYARUL_DATA_DIR=$(mktemp -d)
export MAGYARUL_PORT=18423 MAGYARUL_TUTOR=1 MAGYARUL_SPEECH=1 HF_HUB_OFFLINE=1
export MAGYARUL_TEST_SECRET=$(python3 -c 'import secrets;print(secrets.token_urlsafe(24))')
worker=
cleanup(){
   if [[ -n $worker ]]; then kill "$worker" 2>/dev/null || true; wait "$worker" || true; fi
   rm -rf -- "$MAGYARUL_DATA_DIR"
}
trap cleanup EXIT
[[ -z $(ss -H -lnt "sport = :18423 or sport = :8422") ]] || { echo "Port busy"; exit 1; }
.venv/bin/python -c 'from api.access import save_password,database,os;save_password(database().parent,os.environ["MAGYARUL_TEST_SECRET"])'
.venv/bin/python -m api &
worker=$!
for i in {1..30}; do
    if curl --noproxy '*' -fsS http://127.0.0.1:18423/health >/dev/null 2>&1;then break;fi
    sleep .25
done
kill -0 "$worker"
node web/pilot.mjs
