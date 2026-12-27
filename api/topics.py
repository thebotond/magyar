"""Paired local reading editions and self-contained articles."""

import json

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from learning.catalog import CONTENT
from learning.clips import audio_key, audio_root
from learning.library import approved

ENTRIES = {r["id"]: r for r in json.loads((CONTENT / "topics.json").read_text())}


def reader_copy(key, record):
    fields = (
        "id",
        "name",
        "title",
        "label",
        "collection",
        "group",
        "en",
        "hu",
        "metadata",
        "recipe",
    )
    return {**{f: record[f] for f in fields if f in record}, "published": approved(key, record)}


def routes():
    router = APIRouter(prefix="/api/v1/topics")

    @router.get("")
    def shelf(collection: str | None = None):
        return [
            reader_copy(key, record)
            for key, record in ENTRIES.items()
            if collection is None or record["collection"] == collection
        ]

    @router.get("/{key}")
    def get(key: str):
        if key not in ENTRIES:
            raise HTTPException(404, "Unknown topic")
        return reader_copy(key, ENTRIES[key])

    @router.get("/{key}/clip/{voice}")
    def clip(key: str, voice: str, part: str = "reading"):
        if key not in ENTRIES or voice not in ("anna", "imre"):
            raise HTTPException(404)
        item = ENTRIES[key]
        lines = {"reading": item["hu"]["article"]}
        if "recipe" in item:
            lines["method"] = item["recipe"]["method"][1]
        if part not in lines:
            raise HTTPException(404)
        path = audio_root() / audio_key(lines[part], voice)
        if not path.is_file():
            raise HTTPException(404, "Missing audio")
        return FileResponse(path, media_type="audio/wav")

    return router
