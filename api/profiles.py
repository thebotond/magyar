"""Explicit opt-in local learner profiles and resumable conversations.

Separate SQLite file from the original application marker. Profiles are convenience
identities for a trusted machine, not authentication boundaries.
"""
import json
import os
import re
import sqlite3
import uuid
from contextlib import closing, contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import Field, StringConstraints

from api.speech import parse
from api.tutor import Message, StrictModel, TutorReply, TutorSettings

PROFILE_APP_ID = int.from_bytes(b"MAGP", "big")
LIMIT = 100


class ProfileCreate(StrictModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class SavedReview(StrictModel):
    reply: TutorReply
    support: Literal["english", "hungarian", "none"]


class SavedExchange(StrictModel):
    message: Message
    reply: TutorReply
    support: Literal["english", "hungarian", "none"]
    review: SavedReview | None = None


class ConversationSave(StrictModel):
    settings: TutorSettings
    exchanges: list[SavedExchange] = Field(min_length=1, max_length=LIMIT)
    revision: int = Field(ge=0, le=1000000)


def ident(value: str):
    if not re.fullmatch("[0-9a-f]{32}", value):
        raise HTTPException(404, "Unknown record")
    return value


def now():
    return datetime.now(UTC).isoformat(timespec="seconds")


class ProfileStore:
    def __init__(self, primary: Path):
        self.path = primary.with_name(primary.stem + "-learners.sqlite3")
        # Never follow an unexpected symlink or adopt unrelated data.
        if self.path.is_symlink():
            raise RuntimeError("Unexpected learner database link")
        try:
            fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            with self.connect() as db:
                if (db.execute("PRAGMA application_id").fetchone()[0] != PROFILE_APP_ID
                        or db.execute("PRAGMA user_version").fetchone()[0] != 1):
                    raise RuntimeError("Unknown learner database") from None
        else:
            os.close(fd)
            with self.connect() as db:
                db.executescript(f"""
                    BEGIN IMMEDIATE;
                    PRAGMA application_id = {PROFILE_APP_ID};
                    PRAGMA user_version = 1;
                    CREATE TABLE profiles (
                        id TEXT PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL
                    );
                    CREATE TABLE conversations (
                        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id)
                            ON DELETE CASCADE, title TEXT NOT NULL, settings TEXT NOT NULL,
                        exchanges TEXT NOT NULL, updated TEXT NOT NULL, revision INTEGER NOT NULL
                    );
                    CREATE INDEX conversations_owner ON conversations(profile_id, updated);
                    COMMIT;
                """)

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.path.as_uri() + "?mode=rw", uri=True,
                                     timeout=5.0)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("PRAGMA secure_delete=ON")
            yield db

    @staticmethod
    def require(db, profile):
        if not db.execute("SELECT 1 FROM profiles WHERE id=?", (profile,)).fetchone():
            raise HTTPException(404, "Unknown profile")

    def profiles(self):
        with self.connect() as db:
            return [dict(row) for row in db.execute(
                "SELECT id,name,created FROM profiles ORDER BY created,id"
            )]

    def create(self, name):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("SELECT count(*) FROM profiles").fetchone()[0] >= 20:
                raise HTTPException(409, "Profile limit reached")
            record = {"id": uuid.uuid4().hex, "name": name, "created": now()}
            db.execute("INSERT INTO profiles VALUES (:id,:name,:created)", record)
            return record

    def delete(self, profile):
        with self.connect() as db:
            self.require(db, profile)
            db.execute("DELETE FROM profiles WHERE id=?", (profile,))

    def list(self, profile):
        with self.connect() as db:
            self.require(db, profile)
            return [dict(row) for row in db.execute(
                "SELECT id,title,updated,revision FROM conversations WHERE profile_id=? "
                "ORDER BY updated DESC,id", (profile,)
            )]

    def load(self, profile, session):
        with self.connect() as db:
            self.require(db, profile)
            row = db.execute("SELECT * FROM conversations WHERE profile_id=? AND id=?",
                             (profile, session)).fetchone()
            if row is None:
                raise HTTPException(404, "Unknown conversation")
            return {**dict(row), "settings": json.loads(row["settings"]),
                    "exchanges": json.loads(row["exchanges"])}

    def save(self, profile, session, data: ConversationSave):
        settings = data.settings.model_dump_json()
        exchanges = json.dumps([e.model_dump() for e in data.exchanges], ensure_ascii=False)
        title = " ".join(data.exchanges[0].message.strip().split())[:70]
        if not title:
            title = "Beszélgetés"
        updated = now()
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            self.require(db, profile)
            old = db.execute("SELECT * FROM conversations WHERE id=?", (session,)).fetchone()
            if old is None:
                if data.revision != 0:
                    raise HTTPException(409, "Conversation changed or deleted")
                if db.execute("SELECT count(*) FROM conversations WHERE profile_id=?",
                              (profile,)).fetchone()[0] >= LIMIT:
                    raise HTTPException(409, "Conversation limit reached")
                db.execute("INSERT INTO conversations VALUES (?,?,?,?,?,?,?)",
                           (session, profile, title, settings, exchanges, updated, 1))
                revision = 1
            else:
                if old["profile_id"] != profile:
                    raise HTTPException(404, "Unknown conversation")
                # Idempotent retry even if the prior successful response was lost.
                if old["settings"] == settings and old["exchanges"] == exchanges:
                    return {"id": session, "revision": old["revision"], "title": old["title"],
                            "updated": old["updated"]}
                if old["revision"] != data.revision:
                    raise HTTPException(409, "Conversation changed; reload before saving")
                revision = data.revision + 1
                db.execute("UPDATE conversations SET settings=?,exchanges=?,updated=?,revision=? "
                           "WHERE id=? AND profile_id=?",
                           (settings, exchanges, updated, revision, session, profile))
            return {"id": session, "revision": revision, "title": title, "updated": updated}

    def delete_conversation(self, profile, session):
        with self.connect() as db:
            self.require(db, profile)
            result = db.execute("DELETE FROM conversations WHERE profile_id=? AND id=?",
                                (profile, session))
            if not result.rowcount:
                raise HTTPException(404, "Unknown conversation")


def routes(store: ProfileStore, origin: str):
    router = APIRouter(prefix="/api/v1/profiles")

    def guard(request: Request):
        if request.headers.get("origin") != origin:
            raise HTTPException(403, "Unrecognised origin")

    @router.get("")
    def profiles():
        return store.profiles()

    @router.post("")
    async def create(request: Request):
        guard(request)
        return store.create((await parse(request, ProfileCreate, 512)).name)

    @router.delete("/{profile}")
    def delete(profile: str, request: Request):
        guard(request)
        store.delete(ident(profile))
        return {"deleted": True}

    @router.get("/{profile}/conversations")
    def sessions(profile: str):
        return store.list(ident(profile))

    @router.get("/{profile}/conversations/{session}")
    def load(profile: str, session: str):
        return store.load(ident(profile), ident(session))

    @router.put("/{profile}/conversations/{session}")
    async def save(profile: str, session: str, request: Request):
        guard(request)
        data = await parse(request, ConversationSave, 2 * 1024 * 1024)
        return store.save(ident(profile), ident(session), data)

    @router.delete("/{profile}/conversations/{session}")
    def delete_session(profile: str, session: str, request: Request):
        guard(request)
        store.delete_conversation(ident(profile), ident(session))
        return {"deleted": True}

    return router
