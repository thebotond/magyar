#!/usr/bin/env bash
# Explicit, project-specific CPU speech install. No sudo, shared environments or services.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
base="${XDG_DATA_HOME:-$HOME/.local/share}/magyarul"
# The default application paths are ~/.local/share/magyarul.
if [[ $base != "$HOME/.local/share/magyarul" ]]; then
    echo "Set MAGYARUL_SPEECH_PYTHON and MAGYARUL_SPEECH_MODELS to the paths under $base."
fi
mkdir -p "$base/speech" "$base/models"
python3.12 -m venv "$base/speech/venv"
"$base/speech/venv/bin/python" -m pip install --disable-pip-version-check \
    --require-hashes --only-binary=:all: -r requirements-speech.lock
"$base/speech/venv/bin/python" -m pip check
HF_HUB_DISABLE_TELEMETRY=1 "$base/speech/venv/bin/python" scripts/download_models.py --base "$base" "$@"
echo "Voice assets available. Run make tutor-run."
