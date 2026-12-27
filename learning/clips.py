"""Reproducible script manifest for speech generated on the owner's machine."""

import hashlib
import os
from pathlib import Path

from learning.catalog import clip


def audio_root():
    return Path(
        os.getenv("MAGYARUL_AUDIO_DIR", "~/.local/share/magyarul/course-audio-v2")
    ).expanduser()


def audio_key(text, voice):
    return clip(text, voice) + ".wav"


def ready_audio(text, voice):
    return (audio_root() / audio_key(text, voice)).is_file()


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
