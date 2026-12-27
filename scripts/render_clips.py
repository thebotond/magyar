"""Explicit, offline, CPU-only rendering. Never render personal speech here."""

import json
import os
import tempfile
import wave
from pathlib import Path

from learning.clips import audio_key, audio_root, sha
from learning.syllabus import LESSONS, reserved_audio


def scripts():
    from learning.catalog import rows

    for row in rows("alphabet.psv"):
        yield row[3]
    for row in rows("rules.psv"):
        yield from row[4:6]
    for row in rows("contrasts.psv"):
        yield from row[0:6:3]
        yield from row[2:6:3]
    yield "Egy pogácsa."
    yield "Két pogácsa."
    yield "Sajtos."
    yield from reserved_audio()
    for entry in json.loads(
        (Path(__file__).resolve().parents[1] / "content/topics.json").read_text()
    ):
        yield entry["audio"]
        yield entry["hu"]["article"]
        if "recipe" in entry:
            yield entry["recipe"]["method"][1]
    for entry in LESSONS.values():
        for item in entry["items"]:
            yield item.sound
            yield item.prelude
        yield entry["model"]
        yield entry["ending"]


def main():
    from piper_tts import PiperVoice

    os.umask(0o077)
    root = audio_root()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    models = Path(
        os.getenv("MAGYARUL_SPEECH_MODELS", "~/.local/share/magyarul/models")
    ).expanduser()
    manifest = root / "manifest.json"
    old = json.loads(manifest.read_text()) if manifest.exists() else {}
    rows = {}
    lines = sorted({s for s in scripts() if s})
    for name in ("anna", "imre"):
        model = models / f"hu_HU-{name}-medium.onnx"
        model_sha = sha(model) + ":" + sha(Path(str(model) + ".json"))
        voice = PiperVoice.load(str(model))
        for line in lines:
            key = audio_key(line, name)
            path = root / key
            rec = old.get(key, {})
            if not (
                path.is_file() and rec.get("model") == model_sha and rec.get("hash") == sha(path)
            ):
                with tempfile.NamedTemporaryFile(dir=root, delete=False) as tmp:
                    with wave.open(tmp, "wb") as wav:
                        voice.synthesize_wav(line, wav)
                Path(tmp.name).replace(path)
            with wave.open(str(path)) as wav:
                assert wav.getnframes() > 100 and wav.getframerate() == 22050
            rows[key] = {
                "text": line,
                "voice": name,
                "hash": sha(path),
                "model": model_sha,
                "revision": 1,
                "review": rec.get("review", "draft") if rec.get("hash") == sha(path) else "draft",
            }
        print(name, len(lines), "fixed clips", flush=True)
    temp = manifest.with_suffix(".next")
    temp.write_text(json.dumps(rows, ensure_ascii=False, indent=2))
    temp.replace(manifest)


if __name__ == "__main__":
    main()
