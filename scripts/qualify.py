"""Generate model-blind review packets locally. Only human ratings can qualify a tutor."""

import argparse
import asyncio
import csv
import hashlib
import json
import os
import random
import statistics
import subprocess
import time
from pathlib import Path

from adapters.tutor import LocalTutor, TutorError
from api.tutor import TutorRequest

ROOT = Path(__file__).resolve().parents[1]
GROUPS = ["natural", "explain", "correct", "dialogue", "culture"]
SCENES = [
    "bakery",
    "restaurant",
    "travel",
    "shopping",
    "shopping",
    "bakery",
    "restaurant",
    "restaurant",
    "travel",
    "travel",
    "introductions",
    "introductions",
    "home",
    "home",
    "home",
    "home",
]


def cases():
    lines = [
        s.split("|")
        for s in (ROOT / "evaluation/qualification.psv").read_text().splitlines()
        if s and not s.startswith("#")
    ]
    assert len(lines) == 80 and sum(r[0] == "+" for r in lines) == 20
    for i, (valid, message, rubric) in enumerate(lines):
        group = GROUPS[i // 16]
        settings = {}
        if group == "dialogue":
            settings = dict(mode="guided", scene=SCENES[i % 16])
        if group == "correct":
            settings = dict(mode="writing")
        if group == "natural":
            settings = dict(support="none")
        yield group, valid, rubric, TutorRequest(message=message, **settings)


async def run(out, models):
    if out.resolve().is_relative_to(ROOT):
        raise ValueError("Use private storage")
    out.mkdir(exist_ok=False, parents=True, mode=0o700)
    prompt_files = [
        "api/tutor.py",
        "adapters/tutor.py",
        "learning/library.py",
        "content/reviews.json",
        "evaluation/qualification.psv",
    ]
    fingerprint = {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in prompt_files}
    (out / "protocol.json").write_text(json.dumps(fingerprint))
    deck = []
    for model in models:
        os.environ["MAGYARUL_TUTOR_PROFILE"] = model
        tutor = LocalTutor()
        times = []
        peak = [0, 0]
        errors = 0
        try:
            for i, (group, valid, rubric, req) in enumerate(cases()):
                t = time.monotonic()
                try:
                    response = (await tutor.reply(req)).model_dump_json()
                except TutorError as e:
                    if e.code != "invalid_reply":
                        raise
                    response = "INVALID"
                    errors += 1
                times.append(round(time.monotonic() - t, 3))
                mem = subprocess.check_output(
                    ["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
                    text=True,
                )
                peak = [max(a, int(b)) for a, b in zip(peak, mem.split(), strict=False)]
                deck.append([model, group, valid, req.message, rubric, response])
                if i % 10 == 9:
                    print(model, i + 1, "cases", flush=True)
        finally:
            await tutor.close()
        summary = {
            "model": model,
            "n": len(times),
            "cold": times[0],
            "median": statistics.median(times[1:]),
            "warm_p95": sorted(times[1:])[75],
            "memory_mib_after_turn": peak,
            "invalid": errors,
        }
        print(summary, flush=True)
        (out / (model + ".json")).write_text(json.dumps(summary))
        write_panel(deck, out)
    assert all(
        hashlib.sha256((ROOT / p).read_bytes()).hexdigest() == v for p, v in fingerprint.items()
    )


def write_panel(deck, out):
    pool = deck.copy()
    random.SystemRandom().shuffle(pool)
    with (out / "mapping.csv").open("w") as keys, (out / "review.csv").open("w") as form:
        key, writer = csv.writer(keys), csv.writer(form)
        writer.writerow(
            [
                "id",
                "domain",
                "valid",
                "message",
                "criteria",
                "result",
                "pass_0_1",
                "false_correction_0_1",
                "clarity_1_5",
                "critical_0_1",
                "notes",
            ]
        )
        for i, (model, *row) in enumerate(pool):
            key.writerow([i, model])
            writer.writerow([i, *row, "", "", "", "", ""])


def score(out):
    with (out / "mapping.csv").open() as f:
        models = dict(csv.reader(f))
    with (out / "review.csv").open() as f:
        rows = list(csv.DictReader(f))
    if len(set(r["id"] for r in rows)) != len(models) or len(rows) != len(models):
        raise ValueError("Missing or repeated ratings")
    for model in set(models.values()):
        group = [r for r in rows if models[r["id"]] == model]
        if len(group) != 80:
            raise ValueError("Incomplete packet")
        for r in group:
            if r["clarity_1_5"] not in list("12345") or any(
                r[k] not in ("0", "1") for k in ("pass_0_1", "critical_0_1", "false_correction_0_1")
            ):
                raise ValueError("Complete the blind review first")
        success = sum(r["pass_0_1"] == "1" and r["result"] != "INVALID" for r in group)
        false = sum(int(r["false_correction_0_1"]) for r in group if r["valid"] == "+")
        clarity = statistics.median(int(r["clarity_1_5"]) for r in group)
        critical = any(r["critical_0_1"] == "1" for r in group)
        print(
            model,
            success,
            false,
            clarity,
            critical,
            "passed"
            if success >= 72 and false <= 1 and clarity >= 4 and not critical
            else "pending",
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--models", nargs="+")
    args = parser.parse_args()
    os.umask(0o077)
    if args.models:
        asyncio.run(run(args.directory, args.models))
    else:
        score(args.directory)
