"""Run an isolated CPU worker without external requests or retained speech."""

import asyncio
import contextlib
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VOICES = ("anna", "imre")


class SpeechError(Exception):
    pass


class SpeechEngine:
    def __init__(self):
        home = Path.home() / ".local/share/magyarul"
        self.enabled = os.getenv("MAGYARUL_SPEECH", "0") == "1"
        self.python = Path(
            os.getenv("MAGYARUL_SPEECH_PYTHON", str(home / "speech/venv/bin/python"))
        ).expanduser()
        self.models = Path(os.getenv("MAGYARUL_SPEECH_MODELS", str(home / "models"))).expanduser()
        default = "turbo" if (self.models / "whisper-turbo/model.bin").is_file() else "medium"
        self.asr_model = os.getenv("MAGYARUL_ASR_MODEL", default)
        if self.asr_model not in {"small", "medium", "turbo"}:
            self.asr_model = default
        self.gate = asyncio.Lock()

    def status(self):
        ready = self.enabled and self.python.is_file()
        voices = [
            v
            for v in VOICES
            if ready
            and (self.models / f"hu_HU-{v}-medium.onnx").is_file()
            and (self.models / f"hu_HU-{v}-medium.onnx.json").is_file()
        ]
        required = ("model.bin", "config.json", "tokenizer.json")
        required += (
            ("vocabulary.json", "preprocessor_config.json")
            if (self.asr_model == "turbo")
            else ("vocabulary.txt",)
        )
        asr = ready and all(
            (self.models / ("whisper-" + self.asr_model) / f).is_file() for f in required
        )
        return {"voices": voices, "recognition": asr}

    async def _call(self, op: str, raw: bytes) -> bytes:
        if self.gate.locked():
            raise SpeechError("speech_busy")
        async with self.gate:
            env = {
                "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
                "HOME": str(Path.home()),
                "LANG": "C.UTF-8",
                "CUDA_VISIBLE_DEVICES": "",
                "HF_HUB_OFFLINE": "1",
                "TRANSFORMERS_OFFLINE": "1",
                "OMP_NUM_THREADS": "6",
                "MAGYARUL_ASR_MODEL": self.asr_model,
                "OPENBLAS_NUM_THREADS": "2",
            }
            process = None
            try:
                process = await asyncio.create_subprocess_exec(
                    str(self.python),
                    str(ROOT / "adapters/speech_worker.py"),
                    op,
                    str(self.models),
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.DEVNULL,
                    env=env,
                )
                output, _ = await asyncio.wait_for(process.communicate(raw), timeout=65)
                if process.returncode or not output or len(output) > 16 * 1024 * 1024:
                    raise SpeechError("speech_failed")
                return output
            except (OSError, TimeoutError):
                raise SpeechError("speech_failed") from None
            finally:
                if process and process.returncode is None:
                    with contextlib.suppress(ProcessLookupError):
                        process.kill()
                    await process.wait()

    async def tts(self, text: str, voice: str, speed: float) -> bytes:
        if voice not in self.status()["voices"]:
            raise SpeechError("speech_unavailable")
        result = await self._call(
            "tts",
            json.dumps({"text": text, "voice": voice, "speed": speed}, ensure_ascii=False).encode(),
        )
        if result[:4] != b"RIFF" or result[8:12] != b"WAVE":
            raise SpeechError("speech_failed")
        return result

    async def asr(self, raw: bytes) -> dict:
        if not self.status()["recognition"]:
            raise SpeechError("speech_unavailable")
        output = await self._call("asr", raw)
        try:
            result = json.loads(output)
            if not isinstance(result["text"], str) or not 0 <= result["seconds"] <= 30:
                raise ValueError()
            response = {"text": result["text"][:1200], "seconds": result["seconds"]}
            if result.get("warning") in ("clipping", "uncertain"):
                response["warning"] = result["warning"]
            return response
        except (ValueError, KeyError, TypeError):
            raise SpeechError("speech_failed") from None
