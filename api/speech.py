"""Bounded, strictly same-origin local speech and transcript comparison."""
import re
import unicodedata
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response
from pydantic import Field, StringConstraints, ValidationError

from adapters.speech import SpeechEngine, SpeechError
from api.tutor import StrictModel

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]
MAX_AUDIO = 5 * 1024 * 1024


class Speak(StrictModel):
    text: Text
    voice: Literal["anna", "imre"] = "anna"
    speed: float = Field(default=1.0, ge=0.65, le=1.25)


class Compare(StrictModel):
    reference: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
    ]
    transcript: Annotated[str, StringConstraints(max_length=1200)]


async def body(request: Request, limit: int) -> bytes:
    result = bytearray()
    async for chunk in request.stream():
        if len(result) + len(chunk) > limit:
            raise HTTPException(413, "Request too large")
        result.extend(chunk)
    return bytes(result)


async def parse(request: Request, cls, limit=24000):
    if request.headers.get("content-type", "").split(";")[0] != "application/json":
        raise HTTPException(415, "Expected JSON")
    try:
        return cls.model_validate_json(await body(request, limit))
    except ValidationError:
        raise HTTPException(422, "Invalid request") from None


def compare(reference: str, transcript: str) -> dict:
    """Token edit alignment retains long vowels. This is NOT a phoneme assessment."""
    def words(s):
        return re.findall(r"[^\W\d_]+|\d+", unicodedata.normalize("NFC", s).casefold())
    a, b = words(reference), words(transcript)
    m, n = len(a), len(b)
    matrix = [[i + j if i == 0 or j == 0 else 0 for j in range(n + 1)] for i in range(m + 1)]
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            matrix[i][j] = min(matrix[i-1][j] + 1, matrix[i][j-1] + 1,
                               matrix[i-1][j-1] + (a[i-1] != b[j-1]))
    items = []
    i, j = m, n
    while i or j:
        if i and j and matrix[i][j] == matrix[i-1][j-1] + (a[i-1] != b[j-1]):
            items.append({"target": a[i-1], "heard": b[j-1],
                          "kind": "match" if a[i-1] == b[j-1] else "different"})
            i -= 1
            j -= 1
        elif i and matrix[i][j] == matrix[i-1][j] + 1:
            items.append({"target": a[i-1], "heard": None, "kind": "missing"})
            i -= 1
        else:
            items.append({"target": None, "heard": b[j-1], "kind": "extra"})
            j -= 1
    return {"words": list(reversed(items)), "edits": matrix[m][n], "reference_words": m}


def routes(engine: SpeechEngine, origin: str):
    router = APIRouter(prefix="/api/v1/speech")

    def same_origin(request):
        if request.headers.get("origin") != origin:
            raise HTTPException(403, "Unrecognised origin")

    def fail(error):
        raise HTTPException(409 if str(error) == "speech_busy" else 503, str(error)) from None

    @router.get("/status")
    async def status():
        return engine.status()

    @router.post("/tts")
    async def tts(request: Request):
        same_origin(request)
        data = await parse(request, Speak)
        try:
            wav = await engine.tts(data.text, data.voice, data.speed)
        except SpeechError as exc:
            fail(exc)
        return Response(wav, media_type="audio/wav")

    @router.post("/recognise")
    async def recognise(request: Request):
        same_origin(request)
        if request.headers.get("x-magyarul-consent") != "yes":
            raise HTTPException(403, "Microphone consent required")
        media = request.headers.get("content-type", "").split(";")[0]
        if media not in {"audio/webm", "audio/ogg", "audio/wav", "audio/x-wav", "audio/mp4"}:
            raise HTTPException(415, "Unsupported audio format")
        raw = await body(request, MAX_AUDIO)
        if not raw:
            raise HTTPException(422, "Empty recording")
        try:
            return await engine.asr(raw)
        except SpeechError as exc:
            fail(exc)

    @router.post("/compare")
    async def comparison(request: Request):
        same_origin(request)
        data = await parse(request, Compare)
        return compare(data.reference, data.transcript)

    return router
