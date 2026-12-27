#!/usr/bin/env bash
# User services only. No router changes, inbound SSH setup or external model port.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
unit=magyarul-web.service
name="Magyarul HTTPS from $PWD"
cache=$HOME/.cache/magyarul
binary=$cache/tunnel-bin/cloudflared
version=2026.12.2
digest=758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2
verify(){
    [[ -f "$binary" ]] && echo "$digest  $binary" | sha256sum --check --status -
}
install_connector(){
    mkdir -p "$(dirname "$binary")"
    if ! verify; then
        tmp=$(mktemp "$binary.XXXXXXXX")
        trap 'rm -f -- "$tmp"' EXIT
        curl -fsSL --retry 2 --proto '=https' --proto-redir '=https' \
          "https://github.com/cloudflare/cloudflared/releases/download/$version/cloudflared-linux-amd64" -o "$tmp"
        echo "$digest  $tmp" | sha256sum --check -
        chmod 700 "$tmp"
        mv "$tmp" "$binary"
    fi
    "$binary" --version
}
show_link(){
    systemctl --user is-active --quiet "$unit" && [[ -s $cache/web-url ]] || {
        echo "Web access is offline or starting."; return 1; }
    echo 'https://github.com/thebotond/magyar/blob/live/OPEN.md'
    cat "$cache/web-url"
}
case "$1" in
 web-install) install_connector ;;
 web-start)
    if systemctl --user is-active --quiet "$unit"; then show_link; exit;fi
    install_connector
    test -x .venv/bin/python
    .venv/bin/python -c 'from scripts.launch_link import previous; previous()'
    if ! systemctl --user is-active --quiet magyarul.service; then ./scripts/service.sh start; fi
    [[ $(systemctl --user show magyarul.service -p Description --value) == "Magyarul from $PWD" ]] || {
        echo 'Start the application in this checkout.' >&2; exit 1; }
    opts=()
    # The supervisor publishes a fresh URL only after the remote checks pass.
    rm -f -- "$cache/web-url"
    if [[ -n ${SSH_AUTH_SOCK:-} ]]; then opts+=("--setenv=SSH_AUTH_SOCK=$SSH_AUTH_SOCK");fi
    systemd-run --user --unit="$unit" --collect --service-type=exec --description="$name" \
       --working-directory="$PWD" --property=UMask=0077 --property=NoNewPrivileges=yes \
       --property=BindsTo=magyarul.service --property=After=magyarul.service \
       --property=KillMode=mixed --property=TimeoutStopSec=65 --property=LimitCORE=0 \
       --property=Restart=on-failure --property=RestartSec=20 --property=StartLimitBurst=3 \
       --property=StartLimitIntervalSec=600 --setenv=MAGYARUL_PORT="${MAGYARUL_PORT:-8421}" \
       "${opts[@]}" "$PWD/.venv/bin/python" -m scripts.web_access
    for i in {1..150}; do
       if [[ -s "$cache/web-url" ]] && curl -fsS --max-time 6 "$(cat "$cache/web-url")/" 2>/dev/null | grep -q 'id="password"'; then
           show_link; exit 0
       fi
       sleep 1
    done
    echo 'Check journalctl --user -u magyarul-web.service' >&2
    exit 1 ;;
 web-status) show_link ;;
 web-stop)
    if systemctl --user is-active --quiet "$unit"; then
       [[ $(systemctl --user show "$unit" -p Description --value) == "$name" ]] || exit 1
       systemctl --user stop "$unit"
    fi
    .venv/bin/python -c 'from scripts.launch_link import LINK,clear
if LINK.is_file(): clear(LINK.read_text().strip())'
    echo 'HTTPS access stopped.' ;;
 *) exit 2 ;;
esac
