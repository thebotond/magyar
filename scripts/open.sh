#!/usr/bin/env bash
# Interactive owner launch, suitable for a desktop terminal. No secret on the command line.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -t 0 ]] && [[ ! -t 1 ]]; then
    echo 'Run make open from an interactive terminal on the home PC.' >&2
    exit 1
fi
if ! .venv/bin/python -c 'from api.storage import database
p=database().parent/"login.json"
raise SystemExit(0 if p.is_file() and not p.is_symlink() else 1)'; then
  echo "Set the private household password in this terminal."
  .venv/bin/python -m api.access
fi
if [[ $(systemctl --user show magyarul.service -p ActiveState --value) != active ]]; then
  ./scripts/service.sh start
fi
[[ $(systemctl --user show magyarul.service -p Description --value) == "Magyarul from $PWD" ]] || {
  echo "Another checkout owns the running service."; exit 1; }
./scripts/service.sh status
url="http://127.0.0.1:${MAGYARUL_PORT:-8421}/"
echo "$url"
if [[ -n ${DISPLAY:-}${WAYLAND_DISPLAY:-} ]] && command -v xdg-open >/dev/null; then
   xdg-open "$url"
fi
