"""The only channel from reviewed learning material to the tutor.
Do not import test banks, chat history, or user notebooks in this module.
"""

import hashlib
import json
import re
import sqlite3
from contextlib import closing

from learning.catalog import CONTENT, rows


def digest(record):
    return hashlib.sha256(
        json.dumps(record, ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()


def approved(key, record):
    approvals = json.loads((CONTENT / "reviews.json").read_text())
    check = approvals.get(key, {})
    return check.get("hash") == digest(record) and all(
        check.get(k) for k in ("english", "hungarian", "rights", "independent")
    )


def entries():
    for i, row in enumerate(rows("rules.psv")):
        if approved(f"rule-{i}", row):
            yield (
                f"R{i + 1}",
                row[0] + " " + row[2],
                row[1] + " " + row[3],
                row[4] + " / " + row[5],
            )
    shelf = CONTENT / "topics.json"
    if shelf.exists():
        for item in json.loads(shelf.read_text()):
            if approved(item["id"], item):
                yield ("T" + item["id"], item["en"]["article"], item["hu"]["article"], item["name"])


def retrieve(message, support):
    words = list(dict.fromkeys(w for w in re.findall(r"[^\W\d_]+", message.lower()) if len(w) > 2))[
        :12
    ]
    if not words:
        return {}
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute(
            "CREATE VIRTUAL TABLE shelf USING fts5(id UNINDEXED,en,hu,examples,"
            "tokenize='unicode61 remove_diacritics 0')"
        )
        db.executemany("INSERT INTO shelf VALUES(?,?,?,?)", entries())
        lang = "en" if support == "english" else "hu"
        query = " OR ".join('"' + w + '"' for w in words)
        return {
            key: (text + " " + examples)[:580]
            for key, text, examples in db.execute(
                f"SELECT id,{lang},examples FROM shelf WHERE shelf MATCH ? ORDER BY rank LIMIT 3",
                (query,),
            )
        }
