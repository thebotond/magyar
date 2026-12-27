"""Round-trip non-empty, synthetic learner data. Never open a real account or key."""

import json
import uuid

import pytest

from api.profiles import ProfileStore
from api.storage import initialise
from learning import store
from scripts.backup import restore, snapshot


def test_backup_migration_and_deletion(tmp_path):
    data = tmp_path / "live"
    base = data / "magyarul.sqlite3"
    initialise(base)
    accounts = ProfileStore(base)
    p = accounts.create("Árvíztűrő próba")["id"]
    vault = tmp_path / "backups"
    key = tmp_path / "config" / "test-key"
    with accounts.connect() as db:
        db.execute(
            "INSERT INTO conversations VALUES(?,?,?,?,?,?,?)",
            (uuid.uuid4().hex, p, "Öt szép szó", "{}", json.dumps(["Szia!"]), "2026-01-01", 1),
        )
    # Legacy database has profiles and conversations only.
    old = snapshot(data, vault, key)
    assert key.stat().st_mode & 0o077 == 0
    store.install(accounts)
    store.install(accounts)
    with accounts.connect() as db:
        db.execute("INSERT INTO notebook VALUES (?,?,?,?)", (p, "word.2-1", "Sütő", "2026-04-01"))
        store.put_run(db, p, "2-1", uuid.uuid4().hex, 1, {"step": 2})
        store.schedule(db, p, "2-1", "writing", True, store.day())
        before = store.export(db, p)
    current = snapshot(data, vault, key)
    assert "Árvíztűrő".encode() not in current.read_bytes()
    accounts.delete(p)
    dest = tmp_path / "recovered"
    restore(current, dest, key)
    recovered = ProfileStore(dest / base.name)
    with recovered.connect() as db:
        assert store.export(db, p) == before
    assert accounts.profiles() == []
    with pytest.raises(FileExistsError):
        restore(current, data, key)
    with pytest.raises(ValueError):
        current.write_bytes(current.read_bytes()[:-16])
        restore(current, tmp_path / "damaged", key)
    assert not (tmp_path / "damaged").exists()
    meta = restore(old, tmp_path / "rollback", key)
    assert meta["files"]["magyarul-learners.sqlite3"]["rows"] == {"profiles": 1, "conversations": 1}
    original = ProfileStore(tmp_path / "rollback" / base.name)
    store.install(original)
    with original.connect() as db:
        archived = store.export(db, p)
        assert archived["conversations"] == before["conversations"] and not archived["runs"]
