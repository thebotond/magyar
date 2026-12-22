"""Keep application data outside Git. Stage 0 contains no learner records."""

import os
import sqlite3
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_ID = int.from_bytes(b"MAGY", "big")
VERSION = 1


def database() -> Path:
    base = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
    directory = Path(os.environ.get("MAGYARUL_DATA_DIR") or base / "magyarul").expanduser()
    path = directory.resolve() / "magyarul.sqlite3"
    if path.is_relative_to(ROOT) or path.is_symlink():
        raise ValueError("Choose a private data directory outside the checkout.")
    return path


def initialise(path: Path) -> None:
    """Only initialise a new file. Never adopt or overwrite an unrelated database."""
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        path.touch(mode=0o600, exist_ok=False)
    except FileExistsError:
        if not ready(path):
            raise RuntimeError("Check the existing Magyarul database.") from None
        return
    with closing(sqlite3.connect(path)) as connection, connection:
        connection.execute("BEGIN IMMEDIATE")
        connection.execute(f"PRAGMA application_id = {APP_ID}")
        connection.execute(f"PRAGMA user_version = {VERSION}")


def ready(path: Path) -> bool:
    # A probe must never recreate a missing database.
    try:
        uri = path.as_uri() + "?mode=ro"
        with closing(sqlite3.connect(uri, uri=True, timeout=0.25)) as connection:
            return (
                connection.execute("PRAGMA application_id").fetchone()[0] == APP_ID
                and connection.execute("PRAGMA user_version").fetchone()[0] == VERSION
            )
    except sqlite3.Error:
        return False


if __name__ == "__main__":
    initialise(database())
    print("Magyarul storage is ready.")
