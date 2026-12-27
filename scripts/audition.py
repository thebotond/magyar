"""Create a private, shuffled, level-matched listening panel. No human recordings."""

import csv
import io
import os
import random
import secrets
import subprocess
import time
from pathlib import Path

import numpy as np
import soundfile as sf
from supertonic import TTS

BASE = Path.home() / ".local/share/magyarul"
ROOT = Path(__file__).resolve().parents[1]


def main():
    import json

    os.umask(0o077)
    destination = BASE / "audition" / ("panel-" + secrets.token_hex(4))
    destination.mkdir()
    print(destination, flush=True)
    prompts = (ROOT / "evaluation/listening.txt").read_text().splitlines()
    assert len(prompts) == 40
    tts = TTS(model_dir=BASE / "audition/model", auto_download=False, intra_op_num_threads=4)
    deck = [
        (voice, i, line) for voice in ["anna", "imre", "F1", "M1"] for i, line in enumerate(prompts)
    ]
    random.SystemRandom().shuffle(deck)
    with (
        (destination / "private-key.csv").open("w") as master,
        (destination / "review.csv").open("w") as public,
    ):
        key, form = csv.writer(master), csv.writer(public)
        key.writerow(["clip", "candidate", "item", "reference", "seconds"])
        form.writerow(
            ["clip", "transcription", "naturalness_1_to_5", "ease_1_to_5", "stress", "notes"]
        )
        for idx, (voice, n, line) in enumerate(deck):
            start = time.monotonic()
            if voice in ("anna", "imre"):
                wav = subprocess.run(
                    [
                        str(BASE / "speech/venv/bin/python"),
                        str(ROOT / "adapters/speech_worker.py"),
                        "tts",
                        str(BASE / "models"),
                    ],
                    input=json.dumps(dict(text=line, voice=voice, speed=1)).encode(),
                    capture_output=True,
                    check=True,
                    timeout=30,
                ).stdout
                samples, rate = sf.read(io.BytesIO(wav))
            else:
                wave, _ = tts.synthesize(
                    line, voice_style=tts.get_voice_style(voice_name=voice), lang="hu"
                )
                samples = wave.squeeze()
                rate = tts.sample_rate
            samples = samples * min(
                0.92 / max(0.00001, float(np.max(np.abs(samples)))),
                0.08 / max(0.00001, float(np.sqrt(np.mean(samples**2)))),
            )
            clip = f"{idx + 1:03d}.wav"
            sf.write(destination / clip, samples, rate)
            key.writerow([clip, voice, n + 1, line, round(time.monotonic() - start, 3)])
            form.writerow([clip, "", "", "", "", ""])
            if idx % 20 == 19:
                print(idx + 1, flush=True)


if __name__ == "__main__":
    main()
