"""Take an encrypted SQLite snapshot. Restore into a new private directory only."""

import argparse
import json
import os
import secrets
import shutil
import sqlite3
import subprocess
import tempfile
import zipfile
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path

from adapters.inventory import manifest
from api.profiles import PROFILE_APP_ID
from api.storage import APP_ID, ROOT, database
from learning.clips import audio_root, sha

FILES = {"magyarul.sqlite3": APP_ID, "magyarul-learners.sqlite3": PROFILE_APP_ID}
KEY = Path.home() / ".config/magyarul/backup.key"
VAULT = Path.home() / ".local/state/magyarul/backups"


def external(path):
    if path.is_symlink() or path.resolve().is_relative_to(ROOT):
        raise ValueError("Choose a private location outside the project")
    return path.resolve()


def secret(path, create=False):
    path = external(path)
    if create and not path.exists():
        path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(secrets.token_hex(32).encode() + b"\n")
            f.flush()
            os.fsync(f.fileno())
    info = path.stat()
    if not path.is_file() or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise ValueError("Backup key must be private to the current user")
    data = path.read_bytes()
    if len(data) != 65 or data.count(b"\n") != 1 or not data.endswith(b"\n"):
        raise ValueError("Check the backup key")
    return data


def crypt(src, dst, key, encrypt):
    # Pass the key through stdin only. The ephemeral GnuPG home never sees user keys.
    with tempfile.TemporaryDirectory() as home:
        args = [
            "gpg",
            "--no-options",
            "--homedir",
            home,
            "--batch",
            "--no-symkey-cache",
            "--pinentry-mode",
            "loopback",
            "--passphrase-fd",
            "0",
            "--output",
            str(dst),
        ]
        args += ["--symmetric", "--cipher-algo", "AES256"] if encrypt else ["--decrypt"]
        result = subprocess.run([*args, str(src)], input=key, capture_output=True, timeout=180)
        if result.returncode:
            raise ValueError("Backup encryption or verification failed")


def inspect(path):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        if (
            db.execute("PRAGMA application_id").fetchone()[0] != FILES[path.name]
            or db.execute("PRAGMA user_version").fetchone()[0] != 1
            or db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]
            or db.execute("PRAGMA foreign_key_check").fetchall()
        ):
            raise ValueError("Database validation failed")
        tables = [
            row[0]
            for row in db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        ]
        if not all(name.isidentifier() for name in tables):
            raise ValueError("Unrecognised table")
        counts = {
            name: db.execute(f'SELECT count(*) FROM "{name}"').fetchone()[0] for name in tables
        }
    return {"schema": 1, "sha256": sha(path), "rows": counts}


def source_record(checkout):
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=checkout, text=True).strip()
    clips = audio_root() / "manifest.json"
    return {
        "commit": commit,
        "catalogue": sha(manifest()),
        "clips": sha(clips) if clips.is_file() else None,
        "content": {
            p.name: sha(p)
            for p in sorted((checkout / "content").glob("*"))
            if p.is_file() and p.suffix in {".psv", ".json"}
        },
    }


def snapshot(base, vault=VAULT, keyfile=KEY, checkout=ROOT):
    base, vault = external(base), external(vault)
    vault.mkdir(parents=True, mode=0o700, exist_ok=True)
    if vault.stat().st_mode & 0o077:
        raise ValueError("Use a private backup directory")
    key = secret(keyfile, create=True)
    now = datetime.now(UTC)
    target = vault / (now.strftime("%Y%m%dT%H%M%S") + "-" + secrets.token_hex(5) + ".gpg")
    files = {}
    with tempfile.TemporaryDirectory(dir=vault) as folder:
        stage = Path(folder)
        for name in FILES:
            source = external(base / name)
            with (
                closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as src,
                closing(sqlite3.connect(stage / name)) as dst,
            ):
                src.backup(dst)
            files[name] = inspect(stage / name)
        metadata = {
            "format": 1,
            "created": now.isoformat(),
            "files": files,
            "source": source_record(checkout),
        }
        with zipfile.ZipFile(stage / "data.zip", "x", compression=zipfile.ZIP_DEFLATED) as z:
            for name in FILES:
                z.write(stage / name, name)
            z.writestr("manifest.json", json.dumps(metadata, sort_keys=True))
        crypt(stage / "data.zip", stage / "sealed", key, True)
        # Prove the actual ciphertext is recoverable before advertising it as a snapshot.
        verified = restore(stage / "sealed", stage / "verification", keyfile)
        if verified != metadata:
            raise ValueError("Unexpected snapshot metadata")
        os.link(stage / "sealed", target)
    return target


def restore(archive, destination, keyfile=KEY):
    archive, destination = external(archive), external(destination)
    if destination.exists():
        raise FileExistsError("Refusing to restore over an existing location")
    with tempfile.TemporaryDirectory(dir=destination.parent) as folder:
        stage = Path(folder)
        crypt(archive, stage / "data.zip", secret(keyfile), False)
        clean = stage / "clean"
        clean.mkdir(mode=0o700)
        with zipfile.ZipFile(stage / "data.zip") as z:
            if sorted(z.namelist()) != sorted([*FILES, "manifest.json"]):
                raise ValueError("Unexpected archive members")
            metadata = json.loads(z.read("manifest.json"))
            if metadata["format"] != 1:
                raise ValueError("Unrecognised archive")
            for name in FILES:
                with z.open(name) as src, (clean / name).open("xb") as dst:
                    shutil.copyfileobj(src, dst)
                (clean / name).chmod(0o600)
                if metadata["files"][name] != inspect(clean / name):
                    raise ValueError("Snapshot mismatch")
        destination.mkdir(mode=0o700, exist_ok=False)
        for name in FILES:
            (clean / name).rename(destination / name)
        (destination / "restore.json").write_text(json.dumps(metadata, indent=2))
    return metadata


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    save = sub.add_parser("save")
    save.add_argument("--checkout", type=Path, default=ROOT)
    load = sub.add_parser("restore")
    load.add_argument("archive", type=Path)
    load.add_argument("destination", type=Path)
    args = parser.parse_args()
    if args.action == "save":
        print(snapshot(database().parent, checkout=args.checkout))
    else:
        out = restore(args.archive, args.destination)
        print("Restored and checked both SQLite files from", out["source"]["commit"])
        print(out["files"]["magyarul-learners.sqlite3"]["rows"])


if __name__ == "__main__":
    main()
