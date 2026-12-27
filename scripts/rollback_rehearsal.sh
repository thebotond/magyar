#!/usr/bin/env bash
# Migrate and roll back independent copies. Neither API is ever exposed on the network.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
here="$PWD"
export MAGYARUL_TUTOR=0 MAGYARUL_SPEECH=0
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
archive=$(realpath -e "${1:?Pass the encrypted snapshot to verify}")
for stage in upgrade rollback; do
    .venv/bin/python -m scripts.backup restore "$archive" "$tmp/$stage"
done
commit=$(.venv/bin/python -c 'import json,sys;print(json.load(open(sys.argv[1]))["source"]["commit"])' "$tmp/rollback/restore.json")
[[ "$commit" =~ ^[a-f0-9]{40}$ ]]
git cat-file -e "$commit^{commit}"
git clone --quiet --local --no-hardlinks . "$tmp/checkout"
git -C "$tmp/checkout" checkout --quiet --detach "$commit"
npm --offline --prefix "$tmp/checkout/web" ci --ignore-scripts --no-fund --no-audit
npm --offline --prefix "$tmp/checkout/web" run build
cat >"$tmp/verify.py" <<'PY'
import asyncio
import json
import sqlite3
from contextlib import closing
import httpx
from api.app import create_app
from api.storage import database, initialise

path=database()
report=json.loads((path.parent/"restore.json").read_text())
account=path.with_name("magyarul-learners.sqlite3")
tables=report["files"][account.name]["rows"]
def records():
    with closing(sqlite3.connect(account)) as db:
        return {k:db.execute(f'SELECT * FROM "{k}" ORDER BY rowid').fetchall() for k in tables}

before=records()
initialise(path)
app=create_app(path)
async def verify():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                 base_url="http://127.0.0.1:8421") as client:
        response=await client.get("/health")
        assert response.status_code==200 and response.json()["status"]=="ok"
        assert (await client.get("/")).status_code==200
        if path.parent.name=="upgrade":
            assert (await client.get("/api/v1/profiles")).status_code==401
assert before==records()
asyncio.run(verify())
print(path.parent.name, "health, UI and exact pre-existing records verified",flush=True)
PY
MAGYARUL_DATA_DIR="$tmp/upgrade" PYTHONPATH="$here" "$here/.venv/bin/python" "$tmp/verify.py"
cd "$tmp/checkout"
MAGYARUL_DATA_DIR="$tmp/rollback" PYTHONPATH="$PWD" "$here/.venv/bin/python" "$tmp/verify.py"
echo "Rollback rehearsal completed for $commit"
