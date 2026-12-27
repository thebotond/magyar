"""Blind human listening assessment and private sign-off for fixed recordings."""

import argparse
import csv
import json
import os
from datetime import date
from pathlib import Path
from statistics import median

from learning.catalog import normal
from learning.clips import audio_root
from scripts.editor import require, verify_audio


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    clips = {r["clip"]: r for r in rows}
    require(len(rows) == len(clips) == 160, "Missing or duplicate clip identifiers")
    return clips


def rating(row, field):
    require(row[field] in list("12345"), "Complete all ratings from 1 to 5 before scoring")
    return int(row[field])


def score(panel):
    key = read(panel / "private-key.csv")
    a, b, ease = (read(panel / n) for n in ("listener-a.csv", "listener-b.csv", "learner.csv"))
    require(a.keys() == b.keys() == key.keys() == ease.keys(), "Mismatched panel")
    require({v["candidate"] for v in key.values()} == {"anna", "imre", "F1", "M1"}, "Candidate set")
    results = {}
    for name in ("anna", "imre", "F1", "M1"):
        ids = [k for k, row in key.items() if row["candidate"] == name]
        require(
            len(ids) == 40 and {int(key[k]["item"]) for k in ids} == set(range(1, 41)),
            "Incomplete voice",
        )
        scores = []
        natural = []
        for ratings in (a, b):
            require(
                all(ratings[k]["transcription"].strip() for k in ids),
                "Transcribe all prompts independently, using [skip] if unintelligible",
            )
            scores.append(
                sum(
                    normal(ratings[k]["transcription"]) == normal(key[k]["reference"])
                    for k in ids
                    if int(key[k]["item"]) <= 16
                )
            )
            natural.append(median(rating(ratings[k], "naturalness_1_to_5") for k in ids))
        results[name] = dict(
            contrasts=scores,
            naturalness=natural,
            disagreements=sum(
                normal(a[k]["transcription"]) != normal(b[k]["transcription"]) for k in ids
            ),
            ease=median(rating(ease[k], "ease_1_to_5") for k in ids),
            render_seconds=median(float(key[k]["seconds"]) for k in ids),
            passed=min(scores) == 16 and min(natural) >= 4,
        )
    return results


def review_clip(key, reviewer, expected):
    # The reviewer supplies the hash of the file actually heard. Do not bulk-approve a directory.
    records = verify_audio()
    require(key in records and records[key]["hash"] == expected, "Missing or revised clip")
    require(reviewer and reviewer.strip(), "Enter a reviewer reference")
    root = audio_root()
    rec = records[key]
    rec["review"] = {
        "reviewer": reviewer,
        "date": date.today().isoformat(),
        "hash": rec["hash"],
        "model": rec["model"],
    }
    tmp = root / "reviews.next"
    with tmp.open("x") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)
    tmp.replace(root / "manifest.json")


def reviewed(record):
    status = record.get("review")
    return (
        isinstance(status, dict)
        and status.get("reviewer")
        and status.get("date")
        and (status.get("hash") == record["hash"] and status.get("model") == record["model"])
    )


if __name__ == "__main__":
    os.umask(0o077)
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="action", required=True)
    panel = sub.add_parser("score")
    panel.add_argument("directory", type=Path)
    clip = sub.add_parser("approve-clip")
    clip.add_argument("clip")
    clip.add_argument("hash")
    clip.add_argument("reviewer")
    args = cli.parse_args()
    if args.action == "score":
        print(json.dumps(score(args.directory), indent=2))
    else:
        review_clip(args.clip, args.reviewer, args.hash)
