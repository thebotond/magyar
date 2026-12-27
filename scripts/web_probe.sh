#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
umask 077
export MAGYARUL_DATA_DIR="$(mktemp -d)"
export MAGYARUL_PORT=18426 MAGYARUL_TUTOR=0 MAGYARUL_SPEECH=0 MAGYARUL_WEB_PROBE=1
export FIXTURE="$(python3 -c 'import secrets; print(secrets.token_urlsafe(26))')"
fixture= tunnel=
cleanup(){
  if [[ -n $tunnel ]];then kill "$tunnel" 2>/dev/null || true; wait "$tunnel" || true; fi
  if [[ -n $fixture ]];then kill "$fixture" 2>/dev/null || true; wait "$fixture" || true; fi
  rm -rf -- "$MAGYARUL_DATA_DIR"
}
trap cleanup EXIT
[[ -z $(ss -H -lnt "sport = :18426") && ! -e "$HOME/.cache/magyarul/probe-url" ]] || exit 1
.venv/bin/python -c 'from api.access import save_password,database,os;save_password(database().parent,os.environ["FIXTURE"])'
.venv/bin/python -m api &
fixture=$!
for i in {1..25};do if curl -fsS http://127.0.0.1:18426/health >/dev/null 2>&1; then break;fi;sleep .3;done
.venv/bin/python -m scripts.web_access &
tunnel=$!
export MAGYARUL_PROBE_LINK="$HOME/.cache/magyarul/probe-url"
export PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/magyarul/browsers"
for i in {1..140}; do
    kill -0 "$tunnel" || exit 1
    [[ ! -s $MAGYARUL_PROBE_LINK ]] || break
    sleep 1
done
node web/public-test.mjs
