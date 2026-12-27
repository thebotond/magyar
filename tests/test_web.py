"""Household website isolation. No network or user password is used here."""

import httpx
import pytest

from api.access import save_password
from api.app import create_app
from api.gateway import gateway
from api.storage import initialise
from scripts import launch_link

HOST = "sample-test.trycloudflare.com"
ORIGIN = "https://" + HOST


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_private_bootstrap_and_https_session(tmp_path, monkeypatch):
    import api.access as access

    monkeypatch.setattr(access, "derive", lambda value, salt: value)
    db = tmp_path / "fixture.db"
    initialise(db)
    secret = "synthetic website password"
    save_password(tmp_path, secret)
    public = tmp_path / "built"
    public.mkdir()
    (public / "index.html").write_text("protected-shell")
    (public / "folk.svg").write_text("private-art")
    upstream = httpx.ASGITransport(app=create_app(db, web=public))
    web = gateway(HOST, 8421, transport=upstream)
    transport = httpx.ASGITransport(app=web)
    headers = {"x-forwarded-proto": "https"}

    async with httpx.AsyncClient(transport=transport, base_url=ORIGIN, headers=headers) as c:
        for path in ("/", "/index.html"):
            page = await c.get(path)
            assert 'id="password"' in page.text and "protected-shell" not in page.text
            assert "no-store" in page.headers["cache-control"]
            assert "nonce-" in page.headers["content-security-policy"]
        assert (await c.get("/", headers={"Host": "other.example"})).status_code == 404
        assert (await c.get("/", headers={"x-forwarded-proto": "http"})).status_code == 404
        assert (await c.get("/health")).status_code == 404
        assert (await c.get("/folk.svg")).status_code == 401
        assert (await c.get("/api/v1/grammar")).status_code == 401
        body = {"password": secret}
        login = "/api/v1/login"
        assert (await c.post(login, json=body)).status_code == 403
        denied = await c.post(login, json=body, headers={"origin": "https://elsewhere.example"})
        assert denied.status_code == 403
        c.headers["origin"] = ORIGIN
        assert (await c.post(login, content=b"x" * 2049)).status_code == 413
        signed = await c.post(login, json=body)
        for part in ("Secure", "HttpOnly", "Path=/", "SameSite=strict", "__Host-magyarul="):
            assert part in signed.headers["set-cookie"]
        assert (await c.get("/")).text == "protected-shell"
        assert (await c.get("/folk.svg")).text == "private-art"
        assert (await c.post("/api/v1/logout", json={})).status_code == 403
        c.headers["x-magyarul-csrf"] = signed.json()["csrf"]
        assert (await c.post("/api/v1/logout", json={})).is_success
        assert (await c.get("/folk.svg")).status_code == 401
        assert "protected-shell" not in (await c.get("/")).text


def test_link_belongs_to_one_tunnel(monkeypatch):
    assert ORIGIN in launch_link.render(ORIGIN)
    assert "https://" not in launch_link.render("")
    for sample in ["https://example.org", ORIGIN + "/login", "http://" + HOST]:
        with pytest.raises(ValueError):
            launch_link.render(sample)
    other = "https://a-new-endpoint.trycloudflare.com"
    monkeypatch.setattr(
        launch_link, "previous", lambda: ("test", launch_link.render(other).strip())
    )
    monkeypatch.setattr(launch_link, "git", lambda *args, **kwargs: pytest.fail("unexpected push"))
    launch_link.update("", closing=ORIGIN)
