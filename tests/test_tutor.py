"""Local, synthetic fixtures: no inference, no learner data, no IP sockets."""

import asyncio
import json

import httpx
import pytest

from adapters.tutor import LocalTutor, TutorError, choose_devices
from api.app import create_app
from api.storage import initialise
from api.tutor import TutorReply, TutorRequest, messages, validate_reply

ORIGIN = "http://127.0.0.1:8421"
EXAMPLE = {
    "reply_hu": "Természetesen! Mást is kér?",
    "help_text": "The baker asks whether you want anything else.",
    "correction": {
        "original": "pogácsákat",
        "revised": "pogácsát",
        "explanation": "Use a singular noun after a number.",
        "kind": "error",
    },
    "suggestions": ["Nem, köszönöm."],
}
REQ = {"message": "Két pogácsákat kérek.", "mode": "guided", "scene": "bakery"}


@pytest.fixture
def anyio_backend():
    return "asyncio"


class FakeTutor:
    profile = "fixture"
    result = EXAMPLE

    def status(self):
        return {"state": "ready", "model": self.profile}

    async def reply(self, req):
        return validate_reply(json.dumps(self.result), req)

    async def close(self):
        pass


@pytest.fixture
async def demo(tmp_path):
    db = tmp_path / "state.db"
    initialise(db)
    web = tmp_path / "dist"
    web.mkdir()
    (web / "index.html").write_text("fixture")
    fake = FakeTutor()
    app = create_app(db, web, private=False, tutor=fake)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=ORIGIN, trust_env=False
    ) as client:
        yield client, fake


@pytest.mark.anyio
async def test_private_reply(demo):
    client, _ = demo
    reply = await client.post("/api/v1/chat", json=REQ, headers={"Origin": ORIGIN})
    assert reply.status_code == 200
    assert reply.json()["reply"] == EXAMPLE
    assert (await client.get("/api/v1/chat/status")).json()["model"] == "fixture"
    assert (await client.get("/health")).json()["tutor"] == "ready"


@pytest.mark.anyio
async def test_origin_and_bounds(demo):
    client, _ = demo
    for origin in [None, "https://example.org", "http://127.0.0.1:8422"]:
        r = await client.post(
            "/api/v1/chat", json=REQ, headers={"Origin": origin} if origin else {}
        )
        assert r.status_code == 403
    for invalid in [
        {"message": "x" * 1201},
        {"message": "secret", "model_url": "https://example.org"},
        {"message": "secret", "history": [{"role": "system", "text": "x"}]},
        {"message": "secret", "history": [{"role": "assistant", "text": "x"}]},
        {"message": "secret", "mode": "unrecognised"},
    ]:
        r = await client.post("/api/v1/chat", json=invalid, headers={"Origin": ORIGIN})
        assert r.status_code == 422 and "secret" not in r.text
    r = await client.post("/api/v1/chat", json={"message": "x" * 40001}, headers={"Origin": ORIGIN})
    assert r.status_code == 413


@pytest.mark.parametrize("feedback", ["after", "on_request"])
def test_delayed_feedback(feedback):
    req = TutorRequest(**REQ, feedback=feedback, support="none")
    r = validate_reply(json.dumps(EXAMPLE), req)
    assert r.correction is None and r.help_text is None
    review = req.model_copy(update={"operation": "review"})
    assert validate_reply(json.dumps(EXAMPLE), review).correction.original == "pogácsákat"


def test_correction_grounding_and_bad_json():
    fenced = "```json\n" + json.dumps(EXAMPLE) + "\n```"
    assert validate_reply(fenced, TutorRequest(**REQ)).correction.original == "pogácsákat"
    with pytest.raises(ValueError):
        validate_reply(json.dumps(EXAMPLE), TutorRequest(message="Jó napot!"))
    with pytest.raises(ValueError):
        validate_reply("not json", TutorRequest(**REQ))
    assert "You are the seller behind the counter" in messages(TutorRequest(**REQ))[0]["content"]
    assert len(messages(TutorRequest(**REQ))) == 2


@pytest.mark.anyio
async def test_busy_fallback(demo, monkeypatch):
    client, fake = demo

    async def busy(_req):
        raise TutorError("gpu_busy")

    monkeypatch.setattr(fake, "reply", busy)
    r = await client.post("/api/v1/chat", json=REQ, headers={"Origin": ORIGIN})
    assert r.status_code == 409 and r.json() == {"error": "gpu_busy"}
    assert (await client.get("/api/v1/grammar")).is_success


@pytest.mark.anyio
async def test_request_scoped_cancel(demo, monkeypatch):
    client, fake = demo
    started = asyncio.Event()
    stopped = asyncio.Event()

    async def slow(_req):
        started.set()
        try:
            await asyncio.sleep(60)
        finally:
            stopped.set()

    monkeypatch.setattr(fake, "reply", slow)
    ident = "a" * 32
    task = asyncio.create_task(
        client.post("/api/v1/chat", json={**REQ, "request_id": ident}, headers={"Origin": ORIGIN})
    )
    await started.wait()
    response = await client.post(
        "/api/v1/chat/cancel",
        headers={
            "Origin": ORIGIN,
            "X-Magyarul-Request": "b" * 32,
        },
    )
    assert response.is_success and not stopped.is_set()
    response = await client.post(
        "/api/v1/chat/cancel",
        headers={
            "Origin": "https://example.org",
            "X-Magyarul-Request": ident,
        },
    )
    assert response.status_code == 403 and not stopped.is_set()
    response = await client.post(
        "/api/v1/chat/cancel",
        headers={
            "Origin": ORIGIN,
            "X-Magyarul-Request": ident,
        },
    )
    assert response.is_success and stopped.is_set()
    assert (await task).status_code == 499


def test_gpu_guard(monkeypatch):
    def query(cmd, **_kwargs):
        if "--query-gpu=uuid,memory.free" in cmd:
            return "GPU-a, 15500\nGPU-b, 14500\n"
        return "GPU-a\n"

    monkeypatch.setattr("adapters.tutor.subprocess.check_output", query)
    assert choose_devices(1, 13000) == ["GPU-b"]
    with pytest.raises(TutorError, match="gpu_busy"):
        choose_devices(2, 13000)


@pytest.mark.anyio
async def test_manager_disabled_and_single_request(monkeypatch):
    monkeypatch.setenv("MAGYARUL_TUTOR", "0")
    model = LocalTutor()
    with pytest.raises(TutorError, match="disabled"):
        await model.reply(TutorRequest(**REQ))
    model.enabled = True
    async with model.gate:
        with pytest.raises(TutorError, match="busy"):
            await model.reply(TutorRequest(**REQ))
    await model.close()


@pytest.mark.anyio
async def test_model_retries_malformed_once(monkeypatch):
    monkeypatch.setenv("MAGYARUL_TUTOR", "1")
    model = LocalTutor()
    responses = iter(["invalid", json.dumps(EXAMPLE)])
    count = 0

    async def mock_start(_client):
        model.secret = "fixture"

    async def fake_post(_self, url, *, json, headers):
        nonlocal count
        count += 1
        assert url == "/v1/chat/completions" and headers["Authorization"] == "Bearer fixture"
        assert json["response_format"]["type"] == "json_schema"
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": next(responses)}}]},
            request=httpx.Request("POST", "http://127.0.0.1:8422/v1/chat/completions"),
        )

    monkeypatch.setattr(model, "_start", mock_start)
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    try:
        assert isinstance(await model.reply(TutorRequest(**REQ)), TutorReply)
        assert count == 2
    finally:
        await model.close()


@pytest.mark.anyio
async def test_cancel_and_release(monkeypatch):
    monkeypatch.setenv("MAGYARUL_TUTOR", "1")
    model = LocalTutor()
    started = asyncio.Event()
    stopped = []

    async def start(_client):
        started.set()
        await asyncio.sleep(60)

    async def stop():
        stopped.append(True)

    monkeypatch.setattr(model, "_start", start)
    monkeypatch.setattr(model, "_stop", stop)
    task = asyncio.create_task(model.reply(TutorRequest(**REQ)))
    await started.wait()
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert stopped and not model.gate.locked()


@pytest.mark.anyio
async def test_idle_release(monkeypatch):
    monkeypatch.setenv("MAGYARUL_TUTOR", "1")
    monkeypatch.setattr("adapters.tutor.IDLE_SECONDS", 0.01)
    model = LocalTutor()
    stopped = []

    async def stop():
        stopped.append(True)

    monkeypatch.setattr(model, "_stop", stop)
    await model._expire()
    assert stopped and not model.gate.locked()


def test_vowel_length_reference_and_response_preferences():
    for message in (
        "Explain the difference between long and short vowels.",
        "Mi a rövid és hosszú magánhangzók közötti különbség?",
        "Explain Hungarian vowel length.",
    ):
        concise = messages(TutorRequest(message=message, response_length="concise"))[0]["content"]
        detailed = messages(TutorRequest(message=message, response_length="detailed"))[0]["content"]
        assert "tör (breaks) / tőr (dagger)" in concise
        assert "15–45 Hungarian words" in concise
        assert "130–240 Hungarian words" in detailed
        assert "identical spellings are not minimal pairs" in detailed
    assert "verified minimal pairs" not in messages(TutorRequest(message="Szia!"))[0]["content"]


def test_depth_changes_with_intent_and_mode():
    from api.tutor import needs_expansion, response_plan

    short = TutorReply(reply_hu="Igen, ez így van.")
    for q in (
        "Explain the difference between -ba and -ban.",
        "Miért kerül ide az igekötő?",
        "Kifejtenéd bővebben?",
        "Give two examples of definite conjugation.",
    ):
        request = TutorRequest(message=q)
        assert response_plan(request) == "detailed"
        assert needs_expansion(request, short)
    for req in [
        TutorRequest(message="Szia!", response_length="detailed"),
        TutorRequest(message="Why? Briefly."),
        TutorRequest(message="Hol vagy?", mode="guided"),
        TutorRequest(message="Kávét kérek.", operation="review"),
    ]:
        assert not needs_expansion(req, short)
    assert response_plan(TutorRequest(message="Explain in one sentence.")) == "concise"


@pytest.mark.anyio
async def test_brief_answer_can_expand_with_bounded_fallback(monkeypatch):
    monkeypatch.setenv("MAGYARUL_TUTOR", "1")
    tutor = LocalTutor()
    first = {"reply_hu": "Rövid válasz."}
    longer = {"reply_hu": "A két eset mást jelent. A boltba megyek. A boltban vagyok."}
    queue = iter([json.dumps(first), json.dumps(longer), json.dumps(first), "invalid"])
    prompts = []

    async def mock_start(_client):
        tutor.secret = "fixture"

    async def fake_post(_self, url, *, json, headers):
        prompts.append(json["messages"][0]["content"])
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": next(queue)}}]},
            request=httpx.Request("POST", "http://127.0.0.1:8422" + url),
        )

    monkeypatch.setattr(tutor, "_start", mock_start)
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    try:
        req = TutorRequest(message="Explain -ba and -ban.")
        assert (await tutor.reply(req)).reply_hu == longer["reply_hu"]
        assert "too short" in prompts[1] and "too short" not in prompts[0]
        assert (await tutor.reply(req)).reply_hu == first["reply_hu"]
        assert len(prompts) == 4
    finally:
        await tutor.close()


@pytest.mark.anyio
async def test_automatic_spare_gpu_only(monkeypatch):
    monkeypatch.delenv("MAGYARUL_TUTOR_PROFILE", raising=False)
    monkeypatch.setenv("MAGYARUL_TUTOR", "1")
    tutor = LocalTutor()
    calls = []

    async def start(_client):
        calls.append(tutor.profile)
        if tutor.profile != "qwen3.5-9b-q6_k":
            raise TutorError("gpu_busy")
        tutor.secret = "fixture"

    async def answer(_self, url, *, json, headers):
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": '{"reply_hu":"Szia!"}'}}]},
            request=httpx.Request("POST", "http://127.0.0.1:8422" + url),
        )

    monkeypatch.setattr(tutor, "_start", start)
    monkeypatch.setattr(tutor, "_model", lambda: None)
    monkeypatch.setattr(httpx.AsyncClient, "post", answer)
    try:
        assert (await tutor.reply(TutorRequest(message="Szia!"))).reply_hu == "Szia!"
        assert calls == [tutor.default_profile, "qwen3.5-9b-q6_k"]
        with pytest.raises(TutorError):
            await tutor.reply(TutorRequest(message="Szia!", model_choice="large"))
        assert len(calls) == 3
    finally:
        await tutor.close()
