#!/usr/bin/env bash
# Verify exactly HEAD from a fresh local clone. Only disposable data is used.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
if [[ -n $(git status --porcelain) || -n $(git ls-files -ci --exclude-standard) ]]; then
    echo "Use a clean checkout with no ignored files tracked." >&2
    exit 1
fi
if git grep -IlE 'BEGIN (OPENSSH|RSA|EC|DSA|ENCRYPTED)? ?PRIVATE KEY|gh[pours]_[[:alnum:]]{36,}|github_pat_[[:alnum:]_]{70,}' -- .; then
    echo "Review potential credentials in the listed paths before continuing." >&2
    exit 1
fi
commit=$(git rev-parse HEAD)
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
git clone --local --no-hardlinks --quiet . "$temp/source"
cd "$temp/source"
git checkout --quiet --detach "$commit"
echo "Testing local candidate $commit"
export MAGYARUL_DATA_DIR="$temp/data" MAGYARUL_MANIFEST="$PWD/models.example.toml"
export MAGYARUL_PORT=18420 MAGYARUL_TUTOR=0 MAGYARUL_SPEECH=0
./scripts/setup.sh
sha256sum "$MAGYARUL_DATA_DIR/magyarul.sqlite3" >"$temp/storage.sha256"
./scripts/setup.sh
sha256sum --check "$temp/storage.sha256"
mkdir "$temp/empty"
HOME="$temp/empty" .venv/bin/python -m adapters.inventory | tee "$temp/missing"
[[ $(grep -c 'missing (optional)' "$temp/missing") == 6 ]]
make check
make content
./scripts/e2e.sh
git diff --exit-code
[[ -z $(git status --porcelain) ]]
echo "Clean checkout verified at $commit. No release or tag was created."
