"""Test two browsers with independent cookie jars and a changed password."""

import httpx
import pytest

from api.access import save_password
from api.app import create_app
from api.storage import initialise


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_login_csrf_renewal_and_export(tmp_path):
    path = tmp_path / "demo.db"
    initialise(path)
    app = create_app(path)
    origin = "http://127.0.0.1:8421"

    def client():
        return httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url=origin + "/api/v1/",
            headers={"Origin": origin},
        )

    async with client() as c, client() as outsider:
        assert (await c.get("profiles")).status_code == 401
        secret = "fixture secret in test only"
        save_password(tmp_path, secret)
        assert (await c.post("login", json={"password": "wrong"})).status_code == 401
        r = await c.post("login", json={"password": secret})
        assert "HttpOnly" in r.headers["set-cookie"]
        assert (await c.post("profiles", json={"name": "Practice"})).status_code == 403
        c.headers["X-Magyarul-CSRF"] = r.json()["csrf"]
        profile = (await c.post("profiles", json={"name": "Practice"})).json()["id"]
        assert (await outsider.get("profiles")).status_code == 401
        assert (await outsider.get("today/" + profile)).status_code == 401
        assert (await outsider.get("chat/status")).status_code == 401
        assert (await c.post("me/export/" + profile)).json()["profiles"][0]["id"] == profile
        assert (await c.delete("me/" + profile)).is_success
        assert (await c.get("profiles")).json() == []
        save_password(tmp_path, "second password for this test")
        assert (await c.get("profiles")).status_code == 401


@pytest.mark.anyio
async def test_rate_limit_recent_auth_and_idle_expiry(tmp_path, monkeypatch):
    from types import SimpleNamespace

    import api.access as auth

    path = tmp_path / "temp.db"
    initialise(path)
    now = [100.0]
    monkeypatch.setattr(auth, "time", SimpleNamespace(monotonic=lambda: now[0]))
    monkeypatch.setattr(auth, "derive", lambda value, salt: value)
    secret = "test password fixture"
    save_password(tmp_path, secret)
    origin = "http://127.0.0.1:8421"
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(path)),
        base_url=origin + "/api/v1/",
        headers={"Origin": origin},
    ) as c:
        for _ in range(5):
            assert (await c.post("login", json={"password": "wrong"})).status_code == 401
        assert (await c.post("login", json={"password": secret})).status_code == 429
        now[0] += 61
        r = await c.post("login", json={"password": secret})
        c.headers["X-Magyarul-CSRF"] = r.json()["csrf"]
        profile = (await c.post("profiles", json={"name": "Test"})).json()["id"]
        now[0] += 301
        assert (await c.get("profiles")).is_success
        assert (await c.post("me/export/" + profile)).status_code == 401
        assert (await c.delete("profiles/" + profile)).status_code == 401
        now[0] += 12 * 3600
        assert (await c.get("profiles")).status_code == 401
