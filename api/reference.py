"""Reference material occupies its own namespace, separate from assignments."""

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from learning.catalog import rows
from learning.clips import audio_key, audio_root

LETTERS = rows("alphabet.psv")
RULES = rows("rules.psv")
AUDIO = {f"letter-{i}": r[3] for i, r in enumerate(LETTERS)}
for number, row in enumerate(RULES):
    for k in (4, 5):
        AUDIO[f"rule-{number}-{k}"] = row[k]


CONTRASTS = rows("contrasts.psv")
for number, row in enumerate(CONTRASTS):
    for k in (0, 2, 3, 5):
        AUDIO[f"contrast-{number}-{k}"] = row[k]
for i, word in enumerate(("Egy pogácsa.", "Két pogácsa.", "Sajtos.")):
    AUDIO[f"bakery-{i}"] = word


def routes():
    router = APIRouter(prefix="/api/v1/reference")

    @router.get("")
    def index():
        return {"letters": LETTERS, "rules": RULES, "contrasts": CONTRASTS}

    @router.get("/{key}/{voice}")
    def hear(key: str, voice: str):
        if key not in AUDIO or voice not in ("anna", "imre"):
            raise HTTPException(404)
        path = audio_root() / audio_key(AUDIO[key], voice)
        if not path.is_file():
            raise HTTPException(404)
        return FileResponse(path, media_type="audio/wav")

    return router
