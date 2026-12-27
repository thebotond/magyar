"""Validate, preview and publish complete bilingual records after human review."""

import argparse
import json
import os
import re
import unicodedata
import wave
from collections import Counter
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

from learning.catalog import CONTENT, DOMAINS, REVISION, normal, rows
from learning.clips import audio_key, audio_root, sha
from learning.library import approved, digest
from learning.syllabus import LESSONS, RESERVED, TRANSFER, activities
from scripts.render_clips import scripts

ALPHABET = (
    "a á b c cs d dz dzs e é f g gy h i í j k l ly m n ny o ó ö ő "
    "p q r s sz t ty u ú ü ű v w x y z zs"
).split()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def validate_topic(t):
    key = t["id"]
    require(re.fullmatch("[a-z0-9-]+", key), "Invalid topic identifier")
    require(t["revision"] >= 1 and bool(t["group"]), key)
    require(all(t[k].strip() for k in ("brief", "rights", "name")), key)
    require(all(len(t[k]) == 2 and all(t[k]) for k in ("title", "source", "label")), key)
    link = urlparse(t["source"][1])
    require(link.scheme == "https" and link.hostname and not link.username, key)
    require(not {"word", "lesson", "audio"} & set(t), key)
    for field in ("article", "writer"):
        en, hu = (t[lang][field].strip() for lang in ("en", "hu"))
        require(en and hu and en != hu, f"{key} needs distinct versions of {field}")
    for lang in ("en", "hu"):
        body = t[lang]["article"]
        require("activity" not in t[lang] and "https://" not in body, key)
        require(len(body.split("\n\n")) >= 2 and len(body.split()) >= 40, key)
    if t["collection"] == "cuisine":
        r = t["recipe"]
        require(r["serves"] in (2, 4, 6, 8, 10, 12) and r["minutes"] > 0, key)
        require(len(r["method"]) == 2 and all(r["method"]) and r["ingredients"], key)
        for item in r["ingredients"]:
            require(item["value"] > 0 and len(item["name"]) == 2 and all(item["name"]), key)


def curriculum_hash():
    files = [*CONTENT.glob("unit*.psv"), *CONTENT.glob("test*.psv"), CONTENT / "bakery.psv"]
    # Track the compiled items too, so a template or order change needs a new revision.
    return digest(
        [
            [(p.name, sha(p)) for p in sorted(files)],
            repr(LESSONS),
            repr(RESERVED),
            repr(TRANSFER),
            repr(activities("placement", {})),
        ]
    )


def validate():
    for path in CONTENT.iterdir():
        if path.suffix in (".psv", ".json"):
            require(unicodedata.is_normalized("NFC", path.read_text()), str(path))
    require(set(LESSONS) == {f"{u}-{n}" for u in range(1, 7) for n in range(1, 5)}, "Lessons")
    require(len(RESERVED) == 12 and len(TRANSFER) == 6, "Incomplete check bank")
    require(
        json.loads((CONTENT / "versions.json").read_text()).get(str(REVISION)) == curriculum_hash(),
        "Update the course revision and add a new content fingerprint",
    )
    practice = [i for k in LESSONS for i in LESSONS[k]["items"]]
    require(
        len(practice) == 144 and all(len(v["items"]) == 6 for v in LESSONS.values()), "Practice"
    )
    seen = {normal(i.sound or i.prompt[0]) for i in practice + activities("placement", {})}
    items = practice + activities("placement", {}) + [i[0] for i in TRANSFER.values()]
    for key, (form, spares) in RESERVED.items():
        require(Counter(i.domain for i in form) == {d: 4 for d in DOMAINS}, key)
        require(set(spares) == set(DOMAINS), key)
        for t in [*form, *spares.values()]:
            value = normal(t.sound or t.prompt[0])
            require(value not in seen, "Repeated protected item in " + key)
            seen.add(value)
            items.append(t)
    for item in items:
        require(item.domain in DOMAINS and len(item.prompt) == 2 and all(item.prompt), "Bad prompt")
        require(all(normal(a) and item.correct(a) for a in item.answers), "Rejected variant")
        require(len(set(map(normal, item.answers))) == len(item.answers), "Duplicate answer")
        if item.choices:
            require(len(set(map(normal, item.choices))) == len(item.choices), "Repeated choice")
            require(sum(item.correct(c) for c in item.choices) == 1, "Ambiguous multiple choice")
    contrasts = rows("contrasts.psv")
    require(
        len(contrasts) == 8 and all(len(r) == 8 and all(r) and r[0] != r[3] for r in contrasts),
        "Incomplete contrast",
    )
    letters = rows("alphabet.psv")
    require([x[0] for x in letters] == ALPHABET, "Alphabet order")
    require(all(len(x) == 8 and all(x) and x[7] in ALPHABET for x in letters), "Letter field")
    rules = rows("rules.psv")
    require(
        len(rules) == 12 and all(len(r) == 7 and all(r) and r[-1] in LESSONS for r in rules),
        "Grammar rule or link",
    )
    chapters = rows("grammar.psv")
    ids = {c[0] for c in chapters}
    require(len(chapters) == len(ids) == 40, "Missing grammar chapters")
    for c in chapters:
        require(
            len(c) >= 8 and all(c) and all(len(example.split("~")) == 2 for example in c[6:]), c[0]
        )
    forms = rows("paradigms.psv")
    require(len(forms) == 42, "Missing paradigms")
    for part, verb, gloss, general, definite in forms:
        require(part in ids and gloss and len(general.split()) == 6, verb)
        require(not definite or len(definite.split()) == 6, verb)
    shelf = json.loads((CONTENT / "topics.json").read_text())
    require(
        Counter(t["collection"] for t in shelf)
        == dict(explore=12, history=24, arts=20, cuisine=13, culture=14),
        "Missing collection entries",
    )
    records = {f"rule-{i}": row for i, row in enumerate(rules)}
    for chapter in chapters:
        records["grammar-" + chapter[0]] = [chapter, [f for f in forms if f[0] == chapter[0]]]
    for t in shelf:
        validate_topic(t)
        require(t["id"] not in records, "Repeated topic")
        records[t["id"]] = t
    return records


def verify_audio():
    root = audio_root()
    manifest = json.loads((root / "manifest.json").read_text())
    models = Path(
        os.getenv("MAGYARUL_SPEECH_MODELS", "~/.local/share/magyarul/models")
    ).expanduser()
    expected = set()
    for voice in ("anna", "imre"):
        model = models / f"hu_HU-{voice}-medium.onnx"
        model_hash = sha(model) + ":" + sha(Path(str(model) + ".json"))
        for line in set(filter(bool, scripts())):
            key = audio_key(line, voice)
            rec = manifest[key]
            path = root / key
            expected.add(key)
            require(
                rec["model"] == model_hash
                and rec["hash"] == sha(path)
                and rec["text"] == line
                and rec["voice"] == voice
                and rec["revision"] == 1,
                key,
            )
            with wave.open(str(path)) as wav:
                require(wav.getnframes() > 100 and wav.getframerate() == 22050, key)
    require(expected == set(manifest), "Rebuild the clip manifest")
    print(len(manifest), "clip hashes and paired model configurations verified")
    return manifest


def publish(key, record, reviewers):
    # A typographical change invalidates the previous approval. Never copy approval to a new text.
    require(set(reviewers) == {"english", "hungarian", "rights", "independent"}, "Missing review")
    require(all(v and v.strip() for v in reviewers.values()), "Missing review")
    if isinstance(record, dict):
        validate_topic(record)
    path = CONTENT / "reviews.json"
    current = json.loads(path.read_text())
    current[key] = {**reviewers, "date": str(date.today()), "hash": digest(record)}
    tmp = path.with_suffix(".next")
    with tmp.open("x") as f:
        json.dump(current, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")
    tmp.replace(path)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("action", choices=["validate", "preview", "publish"])
    cli.add_argument("key", nargs="?")
    cli.add_argument("--audio", action="store_true")
    role_names = ("english", "hungarian", "rights", "independent")
    for k in role_names:
        cli.add_argument("--" + k, help="Reviewer identifier or decision reference")
    args = cli.parse_args()
    records = validate()
    if args.audio:
        verify_audio()
    if args.action == "validate":
        print("24 lessons, 144 practice tasks, 144 protected tasks, 36 spares, 6 transfers")
        print("44 letters, 12 short rules, 40 chapters, 42 paradigms, 83 paired topics")
        print(
            sum(approved(k, v) for k, v in records.items()),
            "of",
            len(records),
            "reviewed for lookup",
        )
        return
    if args.key not in records:
        cli.error("Choose a topic ID, grammar chapter ID or rule-0 to rule-11")
    record = records[args.key]
    if args.action == "preview":
        print(json.dumps(record, indent=2, ensure_ascii=False))
        return
    publish(args.key, record, {k: getattr(args, k) for k in role_names})
    print("Review recorded locally. Check and commit the updated register.")


if __name__ == "__main__":
    main()
