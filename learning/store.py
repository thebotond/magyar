"""Transactional course state. Use the same FK boundary as the existing local profiles."""

import json
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from learning.catalog import GAPS, due_gap

# Runs persist across restarts. Immutable attempts keep the item version and first result.
DDL = [
    """CREATE TABLE IF NOT EXISTS runs(
 profile TEXT REFERENCES profiles(id) ON DELETE CASCADE, route TEXT, token TEXT UNIQUE,
 revision INTEGER, state TEXT NOT NULL, changed TEXT, PRIMARY KEY(profile,route))""",
    """CREATE TABLE IF NOT EXISTS attempts(
 profile TEXT REFERENCES profiles(id) ON DELETE CASCADE, id TEXT, request TEXT,
 route TEXT, task TEXT, revision INTEGER, domain TEXT, first_try INTEGER, aided INTEGER,
 correct INTEGER, stamp TEXT, result TEXT, PRIMARY KEY(profile,id))""",
    """CREATE TABLE IF NOT EXISTS replays(
 profile TEXT, id TEXT, plays INTEGER NOT NULL, PRIMARY KEY(profile,id),
 FOREIGN KEY(profile,id) REFERENCES attempts(profile,id) ON DELETE CASCADE)""",
    """CREATE TABLE IF NOT EXISTS skills(
 profile TEXT REFERENCES profiles(id) ON DELETE CASCADE, lesson TEXT, domain TEXT,
 gap INTEGER, due TEXT, success TEXT, days INTEGER, PRIMARY KEY(profile,lesson,domain))""",
    """CREATE TABLE IF NOT EXISTS notebook(
 profile TEXT REFERENCES profiles(id) ON DELETE CASCADE, tag TEXT, text TEXT, changed TEXT,
 PRIMARY KEY(profile,tag))""",
    """CREATE TABLE IF NOT EXISTS cards(
 profile TEXT, tag TEXT, due TEXT, gap INTEGER, PRIMARY KEY(profile,tag),
 FOREIGN KEY(profile,tag) REFERENCES notebook(profile,tag) ON DELETE CASCADE)""",
    """CREATE TABLE IF NOT EXISTS outcomes(
 profile TEXT REFERENCES profiles(id) ON DELETE CASCADE, route TEXT, revision INTEGER,
 score TEXT, passed INTEGER, stamp TEXT, PRIMARY KEY(profile,route,revision))""",
]


def install(store):
    with store.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        for sql in DDL:
            db.execute(sql)


def instant():
    return datetime.now(UTC)


def day():
    return instant().astimezone(ZoneInfo("Europe/London")).date()


def put_run(db, profile, route, token, revision, state):
    db.execute(
        """INSERT OR REPLACE INTO runs VALUES (?,?,?,?,?,?)""",
        (profile, route, token, revision, json.dumps(state), instant().isoformat()),
    )


def schedule(db, profile, lesson, domain, success, today):
    # A retry cannot turn today's miss into independent evidence.
    prev = db.execute(
        "SELECT * FROM skills WHERE profile=? AND lesson=? AND domain=?", (profile, lesson, domain)
    ).fetchone()
    stamp = today.isoformat()
    last = prev["success"] if prev else None
    days = prev["days"] if prev else 0
    gap = due_gap(prev["gap"] if prev else 0, success, bool(last and last != stamp))
    if success and last != stamp:
        days += 1
        last = stamp
    due = (today + timedelta(days=GAPS[gap])).isoformat()
    db.execute(
        "INSERT OR REPLACE INTO skills VALUES(?,?,?,?,?,?,?)",
        (profile, lesson, domain, gap, due, last, days),
    )


def export(db, profile):
    report = {
        table: [dict(r) for r in db.execute(f"SELECT * FROM {table} WHERE {key}=?", (profile,))]
        for table, key in [
            ("profiles", "id"),
            ("conversations", "profile_id"),
            ("runs", "profile"),
            ("attempts", "profile"),
            ("replays", "profile"),
            ("skills", "profile"),
            ("outcomes", "profile"),
            ("notebook", "profile"),
            ("cards", "profile"),
        ]
    }
    # Keep private export useful without providing a correctness oracle mid-assessment.
    for attempt in report["attempts"]:
        if attempt["route"].startswith("check-"):
            attempt.pop("correct")
            attempt.pop("result")
    return report
