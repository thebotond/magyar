#!/usr/bin/env bash
# Ubuntu 24.04 on the home PC. No sudo, system packages, model downloads or services.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
for tool in python3.12 node npm make ss; do
    command -v "$tool" >/dev/null || { echo "Missing prerequisite: $tool" >&2; exit 1; }
done
node -e 'let [major,minor]=process.versions.node.split(".").map(Number);
if(major!==22 || minor<12){console.error("Use Node 22.12 or later in the 22.x series."); process.exit(1)}'
[[ $(npm --version | cut -d. -f1) -ge 10 ]] || { echo "Use npm 10 or later." >&2; exit 1; }
available=$(df -Pk . | awk 'END { print $4 }')
(( available >= 1048576 )) || { echo "Allow 1 GiB free for setup." >&2; exit 1; }

port=${MAGYARUL_PORT:-8421}
if ! [[ $port =~ ^[1-9][0-9]{3,4}$ ]] || ((port < 1024 || port > 65535 || port == 8422)); then
    echo "Choose an app port from 1024 to 65535 excluding 8422." >&2
    exit 1
fi
if [[ -n $(ss -H -lnt "sport = :$port") ]]; then
    echo "TCP $port is busy. Choose a free MAGYARUL_PORT or stop your own preview." >&2
    exit 1
fi
echo "App port $port is free."
if [[ -n $(ss -H -lnt "sport = :8422") ]]; then
    echo "TCP 8422 is busy. Local tutoring will refuse requests until it is free; no process will be changed."
else
    echo "TCP 8422 is free for optional local inference."
fi

python3.12 -m venv .venv
.venv/bin/python -m pip install --disable-pip-version-check --require-hashes --only-binary=:all: -r requirements.lock
.venv/bin/python -m pip check
npm --prefix web ci --no-audit --no-fund --ignore-scripts
npm --prefix web run build
.venv/bin/python -m api.storage
.venv/bin/python -m adapters.inventory
echo "Setup complete. Run make check, then make run or make tutor-run."
