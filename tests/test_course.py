"""Run against disposable local data, without a network socket."""

import uuid
from datetime import date, timedelta

import httpx
import pytest

from api.app import create_app
from api.storage import initialise
from learning import store
from learning.catalog import normal, passed
from learning.syllabus import activities

URL = "http://127.0.0.1:8421"


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client(tmp_path):
    path = tmp_path / "private.db"
    initialise(path)
    app = create_app(path, private=False)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=URL + "/api/v1/", headers={"Origin": URL}
    ) as c:
        yield c, path


def make(s, answer="", op="submit"):
    return {k: s[k] for k in ("token", "turn", "step", "revision")} | {
        "op": op,
        "id": uuid.uuid4().hex,
        "answer": answer,
    }


async def profile(c):
    return (await c.post("profiles", json={"name": "Fixture"})).json()["id"]


@pytest.mark.anyio
async def test_resume_retry_and_replay(client):
    c, path = client
    p = await profile(c)
    start = {"route": "2-1"}
    url = "attempts/" + p
    s = (await c.post("lesson/" + p, json=start)).json()
    assert "answers" not in s and "script" not in s
    assert (await c.post(url, json=make(s) | {"revision": 42})).status_code == 409
    for i, answer in enumerate(
        [
            "két sajtos pogácsát",
            "két sajtos pogácsát",
            "pogácsát",
            "pogácsát",
            "Két sajtos pogácsákat kérek.",
            "Kérek két sajtos pogácsát.",
            "Három sajtos pogácsát kérek.",
            "Két sajtos pogácsát kérek.",
        ]
    ):
        payload = make(s, answer)
        s = (await c.post(url, json=payload)).json()
        assert (await c.post(url, json=payload)).json() == s
        assert (await c.post(url, json=payload | {"answer": "changed"})).status_code == 409
        if i == 4:
            assert not s["correct"] and "singular" in s["feedback"][0]
    assert s["done"]
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(path, private=False)),
        base_url=URL + "/api/v1/",
        headers={"Origin": URL},
    ) as other:
        today = (await other.get("today/" + p)).json()
        assert today["progress"]["2-1"]["done"]
        assert sum(r["total"] for r in today["counts"]) == 8
        assert all(
            r["due"] == (store.day() + timedelta(days=1)).isoformat() for r in today["skills"]
        )


def test_marks_and_spacing(tmp_path):
    from api.profiles import ProfileStore

    p = ProfileStore(tmp_path / "main.db")
    store.install(p)
    uid = p.create("Test")["id"]
    assert normal(" ŐRÜLT! ") == normal("őrült") != normal("örült")
    assert passed([4, 3, 3]) and not passed([4, 4, 2])
    with p.connect() as db:
        start = date(2026, 12, 31)
        for n, gap in enumerate([1, 3, 7, 14, 30, 30]):
            day = start + timedelta(days=n)
            for _ in range(2):
                store.schedule(db, uid, "2-1", "writing", True, day)
            assert db.execute("SELECT due FROM skills").fetchone()[0] == str(
                day + timedelta(days=gap)
            )
        store.schedule(db, uid, "2-1", "writing", False, day)
        assert db.execute("SELECT gap FROM skills").fetchone()[0] == 0
    assert not activities("nonexistent", {})


async def post_ok(c, route, body):
    res = await c.post(route, json=body)
    assert res.is_success, res.text
    return res.json()


@pytest.mark.anyio
async def test_two_forms_and_independent_transfer(client, tmp_path, monkeypatch):
    from api import course
    from learning.clips import audio_key
    from learning.syllabus import RESERVED

    c, path = client
    p = await profile(c)
    monkeypatch.setenv("MAGYARUL_AUDIO_DIR", str(tmp_path))
    start, url, sound = "lesson/" + p, "attempts/" + p, "listen/" + p
    assert (await c.post(start, json={"route": "check-2-b"})).status_code == 409
    for form, score in [("check-2-a", [4, 4, 2]), ("check-2-b", [4, 3, 3])]:
        s = await post_ok(c, start, {"route": form})
        seen = [0, 0, 0]
        for i, item in enumerate(RESERVED[form][0]):
            assert "first" not in s and "correct" not in s and "answers" not in s
            if item.sound:
                request = {"token": s["token"], "step": i, "voice": "anna"}
                assert (await c.post(url, json=make(s, "guess"))).status_code == 422
                (tmp_path / audio_key(item.sound, item.voice)).write_bytes(b"fixture")
                for _ in range(2):
                    assert (await c.post(sound, json=request)).content == b"fixture"
                assert (await c.post(sound, json=request)).status_code == 409
            d = i % 3
            ans = item.answers[0] if seen[d] < score[d] else "wrong"
            seen[d] += 1
            s = await post_ok(c, url, make(s, ans))
        assert s["done"] and s["score"] == score
        if form.endswith("a"):
            assert not s["passed"]
            assert (await c.post(start, json={"route": "check-2-b"})).status_code == 409
            q = await post_ok(c, start, {"route": "review-2-1"})
            for item in activities("review-2-1", {}):
                q = await post_ok(c, url, make(q, item.answers[0]))
        else:
            assert s["passed"]
    assert (await c.post(start, json={"route": "transfer-2"})).status_code == 409
    today = store.day()
    monkeypatch.setattr(store, "day", lambda: today + timedelta(days=7))
    assert (await post_ok(c, start, {"route": "transfer-2"}))["step"] == 0
    assert (await post_ok(c, start, {"route": "check-2-b", "repeat": True}))["unscored"]
    exported = await post_ok(c, "me/export/" + p, {})
    assert len(exported["outcomes"]) == 2 and "correct" not in exported["attempts"][0]
    assert max(r["plays"] for r in exported["replays"]) == 2
    monkeypatch.setattr(course, "REVISION", course.REVISION + 1)
    assert (await c.post(url, json=make(s, "x"))).status_code == 409
    assert (await c.get("today/" + p)).json()["results"] == {}
    assert len((await post_ok(c, "me/export/" + p, {}))["outcomes"]) == 2


@pytest.mark.anyio
async def test_flagged_prompt_replaced_and_unscored_practice(client):
    c, _ = client
    p = await profile(c)
    other = await profile(c)
    s = await post_ok(c, "lesson/" + p, {"route": "check-1-a"})
    url = "attempts/" + p
    assert (await c.post("attempts/" + other, json=make(s, "x"))).status_code == 409
    swap = await post_ok(c, url, make(s, "plausible", "flag"))
    assert s["choices"] != swap["choices"] and not swap["replaceable"]
    assert (await c.post(url, json=make(swap, op="flag"))).status_code == 409
    assert (await c.post(url, json=make(swap, op="solution"))).status_code == 409
    s = await post_ok(c, url, make(swap, op="script"))
    assert s["unscored"] and s["script"]
    for _ in range(12):
        s = await post_ok(c, url, make(s, "practice"))
    assert s["done"] and not s["passed"]
    assert not (await c.get("today/" + p)).json()["results"]
    s = await post_ok(c, "lesson/" + p, {"route": "1-1"})
    await post_ok(c, url, make(s, activities("1-1", {"retry": []})[0].answers[0]))
    assert (await post_ok(c, "lesson/" + p, {"route": "check-1-b"}))["step"] == 0
    assert (await c.delete("me/" + p)).is_success
    assert (await c.get("today/" + p)).status_code == 404
    assert (await c.get("today/" + other)).is_success


@pytest.mark.anyio
async def test_saved_example_returns_tomorrow_without_awarding_marks(client, monkeypatch):
    c, _ = client
    p = await profile(c)
    today = store.day()
    tag = "word.2-1"
    req = dict(tag=tag, text="Két sajtos pogácsát kérek.")
    assert (await c.put("notebook/" + p, json=req)).is_success
    due = str(today + timedelta(days=1))
    body = dict(tag=tag, due=due, recalled=True)
    assert (await c.post("recall/" + p, json=body)).status_code == 409
    monkeypatch.setattr(store, "day", lambda: today + timedelta(days=1))
    assert (await post_ok(c, "recall/" + p, body))["due"] == str(today + timedelta(days=4))
    assert (await c.post("recall/" + p, json=body)).status_code == 409
    assert (await c.put("notebook/" + p, json=req | {"text": ""})).is_success
    report = (await c.get("today/" + p)).json()
    assert not any(report[k] for k in ("skills", "results", "counts", "notes", "cards"))


@pytest.mark.anyio
async def test_six_units_and_twenty_four_lessons_through_current_item_api(client, monkeypatch):
    """Run every first attempt through the same projection as the browser, then revisit."""
    from learning.syllabus import LESSONS

    c, _ = client
    p = await profile(c)
    start, answer = "lesson/" + p, "attempts/" + p
    day = store.day()

    async def complete(route, items):
        current = await post_ok(c, start, {"route": route})
        for i, item in enumerate(items):
            assert current["domain"] == item.domain and current["step"] == i
            assert not {"answers", "solution", "script", "hint"}.intersection(current)
            current = await post_ok(c, answer, make(current, item.answers[-1]))
            assert current["correct"]
        assert current["done"] and current["first"] == len(items)

    for lesson, unit in LESSONS.items():
        await complete(lesson, unit["items"])
    today = (await c.get("today/" + p)).json()
    assert len(today["checks"]) == 6 and not any(r["eligible"] for r in today["checks"].values())
    assert sum(r["unaided"] for r in today["counts"]) == 144
    monkeypatch.setattr(store, "day", lambda: day + timedelta(days=1))
    for lesson in LESSONS:
        await complete("review-" + lesson, activities("review-" + lesson, {}))
    report = (await c.get("today/" + p)).json()
    assert all(r["eligible"] for r in report["checks"].values())
    assert all(
        s["days"] == 2 and s["due"] == str(day + timedelta(days=4)) for s in report["skills"]
    )
