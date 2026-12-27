"""One-shot CPU speech worker in the separate, offline speech environment.

No microphone access, disk recordings, network lookups or GPU allocation.
Communication is through stdin/stdout; caller enforces byte and time limits.
"""

import io
import json
import os
import sys
import wave
from pathlib import Path

MAX_SECONDS = 30


def synthesise(root: Path, data: dict) -> bytes:
    from piper_tts import PiperVoice, SynthesisConfig

    voice = PiperVoice.load(str(root / f"hu_HU-{data['voice']}-medium.onnx"))
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        voice.synthesize_wav(
            data["text"],
            wav,
            syn_config=SynthesisConfig(length_scale=1.0 / data["speed"]),
        )
    return output.getvalue()


def transcribe(root: Path, raw: bytes) -> dict:
    import av
    import numpy as np
    from faster_whisper import WhisperModel

    # Decode only the first bounded audio stream in memory, ignoring video and metadata.
    parts = []
    frames = 0
    with av.open(io.BytesIO(raw), mode="r") as container:
        if not container.streams.audio:
            raise ValueError("No audio.")
        resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)
        for frame in container.decode(audio=0):
            for chunk in resampler.resample(frame):
                frames += chunk.samples
                if frames > MAX_SECONDS * 16000:
                    raise ValueError("Recording too long.")
                parts.append(chunk.to_ndarray().reshape(-1))
        for chunk in resampler.resample(None):
            frames += chunk.samples
            if frames > MAX_SECONDS * 16000:
                raise ValueError("Recording too long.")
            parts.append(chunk.to_ndarray().reshape(-1))
    if frames < 4000:
        raise ValueError("Recording too short.")
    audio = np.concatenate(parts).astype(np.float32)
    if not np.isfinite(audio).all() or np.max(np.abs(audio)) < 0.002:
        return {"text": "", "seconds": round(frames / 16000, 2)}
    # A badly overloaded microphone makes any text comparison misleading.
    if np.mean(np.abs(audio) >= 0.995) > 0.015:
        return {"text": "", "seconds": round(frames / 16000, 2), "warning": "clipping"}
    model = WhisperModel(
        str(root / ("whisper-" + os.environ.get("MAGYARUL_ASR_MODEL", "small"))),
        device="cpu",
        compute_type="int8",
        cpu_threads=6,
        num_workers=1,
        local_files_only=True,
    )
    segments, _ = model.transcribe(
        audio,
        language="hu",
        task="transcribe",
        beam_size=3,
        vad_filter=True,
        condition_on_previous_text=False,
    )
    parts = list(segments)
    if any(s.avg_logprob < -1.0 or s.no_speech_prob > 0.65 for s in parts):
        return {"text": "", "seconds": round(frames / 16000, 2), "warning": "uncertain"}
    text = " ".join(segment.text.strip() for segment in parts).strip()
    return {"text": text[:1200], "seconds": round(frames / 16000, 2)}


if __name__ == "__main__":
    operation, model_root = sys.argv[1:]
    raw = sys.stdin.buffer.read()
    try:
        if operation == "tts":
            result = synthesise(Path(model_root), json.loads(raw))
            sys.stdout.buffer.write(result)
        elif operation == "asr":
            print(json.dumps(transcribe(Path(model_root), raw), ensure_ascii=False))
        else:
            raise ValueError("Unknown operation")
    except Exception:
        # Never log user text, audio, model exceptions or paths.
        sys.exit(2)
