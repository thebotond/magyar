"""Synthetic profile and speech fixtures, with networking disabled by pytest."""
import json
import sqlite3

import httpx
import pytest

from adapters.tutor import LocalTutor
from api.app import create_app
from api.profiles import ProfileStore
from api.speech import compare
from api.storage import initialise
from api.tutor import TutorRequest, instruction

ORIGIN = "http://127.0.0.1:8421"
HEAD = {"Origin": ORIGIN}
SESSION = "a" * 32
SAVED = {
    "settings": {"response_length": "detailed"},
    "exchanges": [{"message": "Jó reggelt!", "support": "english",
                   "reply": {"reply_hu": "Szia! Hogy vagy?", "help_text": None,
                             "correction": None, "suggestions": []}}],
    "revision": 0,
}


class FakeSpeech:
    def status(self):
        return {"voices": ["anna", "imre"], "recognition": True}

    async def tts(self, text, voice, speed):
        assert text == "Ő jól van." and voice == "imre" and speed == 0.75
        return b"RIFF0000WAVEfake"

    async def asr(self, raw):
        assert raw == b"synthetic"
        return {"text": "Jó reggelt!", "seconds": 1.5}


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def demo(tmp_path):
    db = tmp_path / "data" / "magyarul.sqlite3"
    initialise(db)
    web = tmp_path / "dist"
    web.mkdir()
    (web / "index.html").write_text("fixture")
    app = create_app(db, web, private=False, speech=FakeSpeech())
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                 base_url=ORIGIN, trust_env=False) as client:
        yield client, db, web


@pytest.mark.anyio
async def test_profiles_resume_and_delete(demo):
    client, db, web = demo
    base = "/api/v1/profiles"
    old = db.read_bytes()
    assert (await client.get(base)).json() == []
    assert (await client.post(base, json={"name": "private"})).status_code == 403
    p = (await client.post(base, json={"name": "Próba"}, headers=HEAD)).json()["id"]
    q = (await client.post(base, json={"name": "Másik"}, headers=HEAD)).json()["id"]
    route = f"{base}/{p}/conversations/{SESSION}"
    assert (await client.put(route, json=SAVED, headers=HEAD)).json()["revision"] == 1
    assert (await client.put(route, json=SAVED, headers=HEAD)).json()["revision"] == 1
    changed = json.loads(json.dumps(SAVED))
    changed["settings"]["response_length"] = "concise"
    assert (await client.put(route, json=changed, headers=HEAD)).status_code == 409
    changed["revision"] = 1
    assert (await client.put(route, json=changed, headers=HEAD)).json()["revision"] == 2
    assert (await client.get(f"{base}/{q}/conversations/{SESSION}")).status_code == 404
    assert (await client.put(f"{base}/{q}/conversations/{SESSION}",
                             json=SAVED, headers=HEAD)).status_code == 404
    app = create_app(db, web, private=False, speech=FakeSpeech())
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                 base_url=ORIGIN, trust_env=False) as restarted:
        value = (await restarted.get(route)).json()
        assert value["settings"]["response_length"] == "concise"
        assert value["exchanges"][0]["message"] == "Jó reggelt!"
        assert len((await restarted.get(f"{base}/{p}/conversations")).json()) == 1
        assert (await restarted.delete(route, headers=HEAD)).is_success
        assert (await restarted.get(route)).status_code == 404
        await restarted.delete(f"{base}/{p}", headers=HEAD)
        assert len((await restarted.get(base)).json()) == 1
    assert db.read_bytes() == old


def test_unrelated_profile_storage(tmp_path):
    p = tmp_path / "data.sqlite3"
    side = tmp_path / "data-learners.sqlite3"
    side.write_bytes(b"unrelated")
    with pytest.raises((sqlite3.DatabaseError, RuntimeError)):
        ProfileStore(p)
    assert side.read_bytes() == b"unrelated"


@pytest.mark.anyio
async def test_speech_origin_consent_and_audio_limits(demo):
    client, _, _ = demo
    root = "/api/v1/speech"
    assert (await client.get(root+"/status")).json()["voices"] == ["anna", "imre"]
    data = {"text": "Ő jól van.", "voice": "imre", "speed": 0.75}
    assert (await client.post(root+"/tts", json=data)).status_code == 403
    bad_voice = await client.post(root+"/tts", json={**data,"voice":"../x"},headers=HEAD)
    assert bad_voice.status_code == 422
    audio = await client.post(root+"/tts", json=data, headers=HEAD)
    assert audio.headers["content-type"] == "audio/wav" and audio.content.startswith(b"RIFF")
    headers = {**HEAD, "Content-Type": "audio/wav"}
    missing = await client.post(root+"/recognise",content=b"synthetic",headers=headers)
    assert missing.status_code == 403
    headers["X-Magyarul-Consent"] = "yes"
    assert (await client.post(root+"/recognise",content=b"x"*(5*1024*1024+1),
                              headers=headers)).status_code == 413
    result = await client.post(root+"/recognise",content=b"synthetic",headers=headers)
    assert result.json()["text"] == "Jó reggelt!"
    aligned = await client.post(root+"/compare",
                              json={"reference":"Ő jól van.","transcript":"Ö jól van."},
                              headers=HEAD)
    assert aligned.json()["edits"] == 1


def test_alignment_keeps_accents_and_ignores_punctuation():
    assert compare("Ő jól van.", "O\u030b jól van!")["edits"] == 0
    result = compare("Ő jól van.", "Ö van most.")
    assert result["edits"] == 3
    assert compare("Jó reggelt", "")["words"][0]["kind"] == "missing"


def test_reply_length_and_benchmark_schema():
    req = TutorRequest(message="Magyarázd el!", response_length="detailed")
    assert "two to four clear paragraphs" in instruction(req)
    assert "two to four" in instruction(req.model_copy(update={"response_length":"balanced"}))
    assert "60–130" in instruction(TutorRequest(message="Mit csináltál tegnap este?"))
    assert "one or two" in instruction(req.model_copy(update={"response_length":"concise"}))
    model = LocalTutor()
    assert model.profile_for(req.model_copy(update={"model_choice":"fast"})) == (
        "gemma-4-26b-a4b-qat-q4"
    )
    assert model.profile_for(req.model_copy(update={"model_choice":"large"})) == (
        "gemma-4-31b-it-q5_k_m"
    )
    from api.storage import ROOT
    cases = json.loads((ROOT/"evaluation/hu-tutor-v1.json").read_text())
    assert len(cases) == len({c["id"] for c in cases}) == 80
    for case in cases:
        TutorRequest(message=case["message"], **case["settings"])
