"""Synthetic files only. pytest-socket blocks IP connections for the entire suite."""

import hashlib
import sqlite3
from contextlib import closing

import httpx
import pytest

from adapters.inventory import inspect, inventory
from api.app import create_app, port
from api.storage import ROOT, database, initialise, ready


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def demo(tmp_path):
    db = tmp_path / "data" / "test.sqlite3"
    initialise(db)
    web = tmp_path / "dist"
    web.mkdir()
    (web / "index.html").write_text("<title>Árvíztűrő tükörfúrógép</title>", encoding="utf-8")
    transport = httpx.ASGITransport(app=create_app(db, web, private=False))
    async with httpx.AsyncClient(
        transport=transport, base_url="http://127.0.0.1:8421", trust_env=False
    ) as client:
        yield client, db


@pytest.mark.anyio
async def test_offline_page_and_health(demo):
    client, _ = demo
    assert "űrő" in (await client.get("/")).text
    assert (await client.get("/health")).json() == {
        "status": "ok",
        "practice": "ready",
        "storage": "ready",
        "lessons": "ready",
        "tutor": "disabled",
        "speech": "disabled",
    }
    assert (await client.get("/api/v1/missing")).status_code == 404


@pytest.mark.anyio
async def test_grammar_and_collections_have_no_practice_material(demo):
    c, _ = demo
    assert (await c.get("/api/v1/greetings")).status_code == 404
    book = (await c.get("/api/v1/grammar")).json()
    assert len(book["chapters"]) == 40 and len(book["forms"]) == 42
    topics = (await c.get("/api/v1/topics")).json()
    assert len(topics) == 83
    for entry in topics:
        assert {"lesson", "word", "source", "brief"}.isdisjoint(entry)
        assert all("activity" not in entry[lang] for lang in ("en", "hu"))


@pytest.mark.anyio
async def test_no_cross_origin_or_private_files(demo):
    client, _ = demo
    assert (await client.get("/", headers={"Host": "outside.example"})).status_code == 400
    assert (await client.get("/", headers={"Origin": "http://127.0.0.1:8422"})).status_code == 403
    for private in ("/.env", "/openapi.json"):
        assert (await client.get(private)).status_code == 404
    assert "microphone=(self)" in (await client.get("/")).headers["permissions-policy"]


@pytest.mark.anyio
async def test_health_does_not_replace_missing_database(demo):
    client, db = demo
    db.unlink()
    response = await client.get("/health")
    assert response.status_code == 503
    assert response.json()["storage"] == "unavailable"
    assert not db.exists()
    assert (await client.get("/api/v1/grammar")).is_success


def test_repeat_setup_preserves_existing_rows(tmp_path):
    db = tmp_path / "state.db"
    initialise(db)
    with closing(sqlite3.connect(db)) as connection, connection:
        connection.execute("CREATE TABLE sample(value TEXT)")
        connection.execute("INSERT INTO sample VALUES (?)", ("őű",))
    before = db.read_bytes()
    initialise(db)
    assert ready(db) and db.read_bytes() == before


def test_unrelated_database_is_untouched(tmp_path):
    db = tmp_path / "unrelated.db"
    db.write_bytes(b"unrelated")
    with pytest.raises(RuntimeError):
        initialise(db)
    assert db.read_bytes() == b"unrelated"


def test_no_checkout_data_or_inference_port(monkeypatch):
    monkeypatch.setenv("MAGYARUL_DATA_DIR", str(ROOT / "data"))
    monkeypatch.setenv("MAGYARUL_PORT", "8422")
    with pytest.raises(ValueError):
        database()
    with pytest.raises(ValueError):
        port()


def test_missing_models_in_empty_home(tmp_path, monkeypatch):
    monkeypatch.setenv("HOME", str(tmp_path))
    result = inventory(ROOT / "models.example.toml")
    assert len(result) == 6
    assert all(line.endswith("missing (optional)") for line in result)
    assert list(tmp_path.iterdir()) == []


def test_model_pin_and_header(tmp_path):
    model = tmp_path / "fake.gguf"
    model.write_bytes(b"GGUFfixture")
    entry = {"path": str(model), "sha256": hashlib.sha256(model.read_bytes()).hexdigest()}
    assert entry["sha256"] in inspect(entry)
    model.write_bytes(b"GGUFchanged")
    with pytest.raises(ValueError, match="SHA-256"):
        inspect(entry)
    model.write_bytes(b"html")
    with pytest.raises(ValueError, match="header"):
        inspect(entry)


def test_missing_piper_config_and_nonlocal_path(tmp_path):
    voice = tmp_path / "dummy.onnx"
    voice.write_bytes(b"test")
    assert "missing matching" in inspect({"path": str(voice)})
    with pytest.raises(ValueError):
        inspect({"path": "https://example.org/model.gguf"})
