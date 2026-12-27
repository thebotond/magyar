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
    app = create_app(path,private=False)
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
        transport=httpx.ASGITransport(app=create_app(path,private=False)),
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
