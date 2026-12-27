"""Local release gate. Report outstanding evidence without generating any approvals."""

import argparse
import json
import subprocess
import tomllib
from pathlib import Path

from adapters.inventory import manifest
from adapters.speech import SpeechEngine
from adapters.tutor import LocalTutor
from api.storage import ROOT
from learning.library import approved
from scripts.download_models import GEMMA, TURBO_FILES, VOICE_FILES, digest
from scripts.editor import validate, verify_audio
from scripts.listeners import reviewed
from scripts.listeners import score as listen
from scripts.qualify import score as assess

STATE = Path.home() / ".local/state/magyarul"
REVIEWS = (
    "course_english",
    "course_hungarian",
    "independence",
    "source_rights",
    "recipes",
    "consented_reference",
    "windows_private_route",
    "windows_reconnect",
    "microphone_fallback",
    "learner_next_day",
    "partner",
    "keyboard_zoom",
    "rollback",
    "private_latency",
    "actions_disabled",
    "maintainer",
)


def verify_models():
    candidates = json.loads((ROOT / "evaluation/baseline-models.json").read_text())
    candidates["gemma-4-26b-a4b-qat-q4"] = GEMMA[-1]
    engine = SpeechEngine()
    items = {row["id"]: row for row in tomllib.loads(manifest().read_text())["candidate"]}
    for voice, hashes in VOICE_FILES.items():
        candidates[f"piper-{voice}"] = hashes[0]
        p = engine.models / f"hu_HU-{voice}-medium.onnx"
        if p.resolve() != Path(items[f"piper-{voice}"]["path"]).expanduser().resolve():
            raise ValueError("Rendering and runtime voice paths differ")
        if digest(Path(str(p) + ".json")) != hashes[1]:
            raise ValueError("Incorrect voice configuration")
    for name, expected in candidates.items():
        item = items[name]
        got = digest(Path(item["path"]).expanduser())
        if got != expected or item.get("sha256", expected) != expected:
            raise ValueError("Model changed. Re-evaluate " + name)
        print(name, "matches baseline", flush=True)
    for name, expected in TURBO_FILES.items():
        if digest(engine.models / "whisper-turbo" / name) != expected:
            raise ValueError("Whisper Turbo asset changed")
    if not LocalTutor().binary.is_file() or not engine.python.is_file():
        raise ValueError("Local inference runtime missing")
    print("Whisper Turbo assets and local runtimes present", flush=True)


def gates():
    def git(*a):
        return subprocess.check_output(["git", *a], cwd=ROOT, text=True).strip()

    commit = git("rev-parse", "HEAD")
    print("Candidate", commit)
    if git("status", "--porcelain") or git("ls-files", ".github/workflows"):
        yield "Check working tree or forbidden workflow"
    records = validate()
    drafts = sum(not approved(k, v) for k, v in records.items())
    if drafts:
        yield f"{drafts} topic or rule reviews"
    clips = verify_audio()
    pending = sum(not reviewed(v) for v in clips.values())
    if pending:
        yield f"{pending} fixed audio reviews"
    location = STATE / commit / "acceptance.json"
    evidence = json.loads(location.read_text()) if location.is_file() else {}
    if evidence.get("commit") != commit:
        yield "Exact-commit record at " + str(location)
    for field in REVIEWS:
        value = evidence.get(field)
        if not isinstance(value, str) or not value.strip():
            yield field.replace("_", " ")
    if "voice_panel" in evidence:
        scores = listen(Path(evidence["voice_panel"]).expanduser())
        for voice in ("anna", "imre"):
            if not scores[voice]["passed"]:
                yield voice + " listening criteria"
    else:
        yield "Two independent listening sheets and the learner ease ratings"
    if "tutor_panel" in evidence:
        passed = assess(Path(evidence["tutor_panel"]).expanduser())
        if not passed.get(LocalTutor().default_profile):
            yield "Tutor qualification"
    else:
        yield "Blind Hungarian judgements and English learner clarity scores"


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--models", action="store_true")
    if cli.parse_args().models:
        verify_models()
        return
    blockers = list(gates())
    for b in blockers:
        print("Pending ·", b)
    if blockers:
        raise SystemExit("Pilot only. Release is blocked.")
    print("Recorded release checks passed. No tag created.")


if __name__ == "__main__":
    main()
