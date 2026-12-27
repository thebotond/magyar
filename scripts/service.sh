#!/usr/bin/env bash
# A transient user service. It has no root, boot or SSH configuration.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
unit=magyarul.service
action=${1:-status}
port=${MAGYARUL_PORT:-8421}
if [[ ! $port =~ ^[1-9][0-9]{3,4}$ ]] || (( port > 65535 || port < 1024 || port == 8422 )); then
   echo "Check MAGYARUL_PORT" >&2; exit 1
fi
if [[ $action == status ]]; then
    systemctl --user show "$unit" -p ActiveState -p MainPID
    curl --noproxy '*' --max-time 4 -fsS "http://127.0.0.1:$port/health"
    echo
    exit
fi
if [[ $action == stop ]]; then
    [[ $(systemctl --user show "$unit" -p Description --value) == "Magyarul from $PWD" ]] || {
        echo "No running service owned by this checkout." >&2; exit 1; }
    systemctl --user stop "$unit"
    exit
fi
case "$action" in
    start) tutor=1; speech=1 ;;
    model-free) tutor=0; speech=0 ;;
    *) echo "Choose start, stop, status or model-free" >&2; exit 2 ;;
esac
[[ -x .venv/bin/python && -f web/dist/index.html ]] || { echo 'Run make setup first'; exit 1; }
if [[ -n $(ss -H -lnt "sport = :$port") ]]; then echo "Port $port in use"; exit 1; fi
options=()
for key in MAGYARUL_DATA_DIR MAGYARUL_MANIFEST MAGYARUL_LLAMA_SERVER MAGYARUL_TUTOR_PROFILE \
           MAGYARUL_SPEECH_PYTHON MAGYARUL_SPEECH_MODELS MAGYARUL_ASR_MODEL MAGYARUL_AUDIO_DIR \
           XDG_DATA_HOME; do
    if [[ -n ${!key:-} ]]; then options+=("--setenv=$key=${!key}"); fi
done
systemd-run --user --unit="$unit" --collect --service-type=exec --working-directory="$PWD" \
    --description="Magyarul from $PWD" --property=UMask=0077 --property=KillMode=mixed \
    --property=TimeoutStopSec=20 --property=NoNewPrivileges=yes --property=LimitCORE=0 \
    --setenv=MAGYARUL_PORT="$port" --setenv=MAGYARUL_TUTOR="$tutor" \
    --setenv=MAGYARUL_SPEECH="$speech" --setenv=HF_HUB_OFFLINE=1 \
    --setenv=HF_HUB_DISABLE_TELEMETRY=1 "${options[@]}" "$PWD/.venv/bin/python" -m api
for attempt in {1..40}; do
    if curl --noproxy '*' --max-time 2 -fsS "http://127.0.0.1:$port/health" 2>/dev/null; then
        echo; exit 0
    fi
    sleep .25
done
echo 'Start failed. Check systemctl --user status magyarul.service.' >&2
exit 1
