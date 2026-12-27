"""A conservative automatic screen. No inference, prompt changes or human ratings."""

import argparse
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path

from learning.catalog import normal
from scripts.qualify import ROOT, cases


def groups(out):
    for name, expected in json.loads((out / "protocol.json").read_text()).items():
        if name not in {
            "api/tutor.py",
            "adapters/tutor.py",
            "learning/library.py",
            "content/reviews.json",
            "evaluation/qualification.psv",
        }:
            raise ValueError("Unrecognised protocol")
        if hashlib.sha256((ROOT / name).read_bytes()).hexdigest() != expected:
            raise ValueError("The prompt or retrieval material changed. Requalify this build.")
    with (out / "mapping.csv").open() as f:
        pairs = list(csv.reader(f))
    models = dict(pairs)
    with (out / "review.csv").open(encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    if (
        len(models) != len(pairs)
        or len(rows) != len(models)
        or {r["id"] for r in rows} != models.keys()
        or not rows
    ):
        raise ValueError("Missing or repeated cases")
    expected = Counter((g, v, c, r.message) for g, v, c, r in cases())
    for model in sorted(set(models.values())):
        batch = [r for r in rows if models[r["id"]] == model]
        if expected != Counter(
            (r["domain"], r["valid"], r["criteria"], r["message"]) for r in batch
        ):
            raise ValueError("Check case identity and coverage")
        yield model, batch


def evaluate(rows):
    mistakes = [r for r in rows if r["domain"] == "correct" and r["valid"] == "-"]
    targets = (ROOT / "evaluation/correction-targets.psv").read_text().splitlines()
    valid = errors = invalid = matches = 0
    for r in rows:
        if r["result"] == "INVALID":
            invalid += 1
        elif r["valid"] == "+":
            valid += 1
            if (json.loads(r["result"]).get("correction") or {}).get("kind") == "error":
                errors += 1
    for change in targets:
        start, end = change.split("|")
        # Match a whole input token to avoid a hit inside another inflected word.
        candidates = [
            r
            for r in mistakes
            if start in normal(r["message"]).split()
            or start.casefold() in normal(r["message"]).split()
        ]
        if len(candidates) != 1:
            raise ValueError("Ambiguous reference")
        r = candidates[0]
        if r["result"] == "INVALID":
            continue
        c = json.loads(r["result"]).get("correction")
        if c and c["kind"] == "error":
            given = r["message"].replace(c["original"], c["revised"], 1)
            expected = r["message"].replace(start, end, 1)
            matches += int(normal(given) == normal(expected))
    return {
        "exact_correction_12": matches,
        "valid_structured_20": valid,
        "error_labels_on_valid": errors,
        "invalid_outputs_80": invalid,
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("directory", type=Path)
    args = cli.parse_args()
    for key, rows in groups(args.directory):
        print(key, evaluate(rows))
