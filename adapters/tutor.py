"""Own a private, lazy llama.cpp process. Never attach to an unrelated service."""

import asyncio
import contextlib
import os
import secrets
import subprocess
import tempfile
import time
import tomllib
from pathlib import Path

import httpx
from pydantic import ValidationError

from adapters.inventory import manifest
from api.tutor import (
    TutorReply,
    TutorRequest,
    messages,
    needs_expansion,
    response_plan,
    validate_reply,
)

PORT = 8422
IDLE_SECONDS = 180
PROFILES = {
    "qwen3.5-9b-q6_k": (1, 11500),
    "qwen3.8-27b-ud-q6_k": (2, 14500),
    "gemma-4-31b-it-q5_k_m": (2, 14500),
    "gemma-4-26b-a4b-qat-q4": (2, 11500),
}


class TutorError(Exception):
    def __init__(self, code: str):
        self.code = code


def choose_devices(count: int, required: int) -> list[str]:
    """Only consider idle cards with headroom, never evict another workload."""
    query = ["nvidia-smi", "--format=csv,noheader,nounits"]
    try:
        rows = subprocess.check_output(
            [*query, "--query-gpu=uuid,memory.free"], text=True, timeout=4
        )
        occupied = subprocess.check_output(
            [*query, "--query-compute-apps=gpu_uuid"], text=True, timeout=4
        )
        free = [(row.split(",")[0].strip(), int(row.split(",")[1])) for row in rows.splitlines()]
        usable = [
            u
            for u, m in sorted(free, key=lambda x: -x[1])
            if m >= required and u not in {line.strip() for line in occupied.splitlines()}
        ]
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        raise TutorError("gpu_unavailable") from None
    if len(usable) < count:
        raise TutorError("gpu_busy")
    return usable[:count]


class LocalTutor:
    def __init__(self):
        self.enabled = os.getenv("MAGYARUL_TUTOR", "0") == "1"
        self.default_profile = os.getenv("MAGYARUL_TUTOR_PROFILE", "")
        self.allow_spare = not self.default_profile
        if not self.default_profile:
            # Use the fast model only when it actually exists in the configured manifest.
            try:
                data = tomllib.loads(manifest().read_text(encoding="utf-8"))
                candidate = next(
                    e for e in data["candidate"] if e["id"] == "gemma-4-26b-a4b-qat-q4"
                )
                fast = Path(candidate["path"]).expanduser().is_file()
            except (OSError, ValueError, KeyError, StopIteration, TypeError):
                fast = False
            self.default_profile = "gemma-4-26b-a4b-qat-q4" if fast else "gemma-4-31b-it-q5_k_m"
        self.profile = self.default_profile
        self.binary = Path(
            os.getenv("MAGYARUL_LLAMA_SERVER", "~/projects/llama.cpp/build/bin/llama-server")
        ).expanduser()
        self.process: asyncio.subprocess.Process | None = None
        self.secret: str | None = None
        self.temp: tempfile.TemporaryDirectory | None = None
        self.gate = asyncio.Lock()
        self.idle: asyncio.Task | None = None
        self.phase = "cold" if self.enabled else "disabled"

    def profile_for(self, req: TutorRequest) -> str:
        # Keep the warm one-card model for this conversation until it expires.
        if (
            req.model_choice == "automatic"
            and self.profile == "qwen3.5-9b-q6_k"
            and self.process
            and self.process.returncode is None
        ):
            return self.profile
        return {
            "automatic": self.default_profile,
            "fast": "gemma-4-26b-a4b-qat-q4",
            "large": "gemma-4-31b-it-q5_k_m",
        }[req.model_choice]

    def status(self) -> dict:
        state = self.phase
        if self.process and self.process.returncode is not None:
            state = "cold"
        return {"state": state, "model": self.profile if self.enabled else None}

    async def _stop(self):
        if self.process and self.process.returncode is None:
            with contextlib.suppress(ProcessLookupError):
                self.process.terminate()
            try:
                await asyncio.wait_for(self.process.wait(), 5)
            except TimeoutError:
                with contextlib.suppress(ProcessLookupError):
                    self.process.kill()
                await self.process.wait()
        self.process = None
        self.secret = None
        if self.temp:
            self.temp.cleanup()
            self.temp = None
        self.phase = "cold" if self.enabled else "disabled"

    async def close(self):
        if self.idle:
            self.idle.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self.idle
            self.idle = None
        async with self.gate:
            await self._stop()

    async def _expire(self):
        await asyncio.sleep(IDLE_SECONDS)
        async with self.gate:
            await self._stop()

    def _model(self) -> Path:
        try:
            if self.profile not in PROFILES or not self.binary.is_file():
                raise ValueError()
            data = tomllib.loads(manifest().read_text(encoding="utf-8"))
            entry = next(e for e in data["candidate"] if e["id"] == self.profile)
            model = Path(entry["path"]).expanduser()
            if not model.is_absolute() or model.suffix != ".gguf":
                raise ValueError()
            with model.open("rb") as stream:
                if stream.read(4) != b"GGUF":
                    raise ValueError()
            return model
        except (OSError, ValueError, KeyError, StopIteration, TypeError):
            raise TutorError("configuration") from None

    async def _start(self, client: httpx.AsyncClient):
        if self.process and self.process.returncode is None:
            return
        await self._stop()
        model = self._model()
        # Don't connect to or replace a listener that did not originate in this manager.
        try:
            reader, writer = await asyncio.wait_for(asyncio.open_connection("127.0.0.1", PORT), 0.5)
            writer.close()
            await writer.wait_closed()
        except ConnectionRefusedError:
            pass
        except OSError:
            raise TutorError("port_busy") from None
        except TimeoutError:
            raise TutorError("port_busy") from None
        else:
            raise TutorError("port_busy")
        devices = await asyncio.to_thread(choose_devices, *PROFILES[self.profile])
        self.temp = tempfile.TemporaryDirectory(prefix="magyarul-inference-")
        keyfile = Path(self.temp.name) / "key"
        self.secret = secrets.token_urlsafe(32)
        keyfile.write_text(self.secret + "\n", encoding="utf-8")
        keyfile.chmod(0o600)
        env = {
            k: os.environ[k] for k in ("PATH", "HOME", "LANG", "LD_LIBRARY_PATH") if k in os.environ
        }
        env.update(CUDA_VISIBLE_DEVICES=",".join(devices), HF_HUB_OFFLINE="1")
        args = [
            str(self.binary),
            "-m",
            str(model),
            "--host",
            "127.0.0.1",
            "--port",
            str(PORT),
            "--alias",
            self.profile,
            "--ctx-size",
            "8192",
            "--parallel",
            "1",
            "--gpu-layers",
            "999",
            "--fit",
            "off",
            "--flash-attn",
            "on",
            "--reasoning",
            "off",
            "--no-context-shift",
            "--no-ui",
            "--no-slots",
            "--no-mmproj",
            "--offline",
            "--no-cache-prompt",
            "--cache-ram",
            "0",
            "--api-key-file",
            str(keyfile),
            "--log-disable",
        ]
        if self.profile.startswith("gemma-4-"):
            args.append("--skip-chat-parsing")
        self.phase = "loading"
        try:
            self.process = await asyncio.create_subprocess_exec(
                *args, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
            )
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                if self.process.returncode is not None:
                    raise TutorError("model_start_failed")
                try:
                    r = await client.get("/health", timeout=1)
                    if r.status_code == 200 and r.json().get("status") == "ok":
                        models = await client.get(
                            "/v1/models",
                            headers={"Authorization": f"Bearer {self.secret}"},
                            timeout=2,
                        )
                        if models.status_code == 200 and any(
                            m.get("id") == self.profile for m in models.json().get("data", [])
                        ):
                            self.phase = "ready"
                            return
                except (httpx.HTTPError, ValueError):
                    pass
                await asyncio.sleep(0.35)
            raise TutorError("model_start_failed")
        except OSError:
            raise TutorError("model_start_failed") from None

    async def reply(self, req: TutorRequest) -> TutorReply:
        if not self.enabled:
            raise TutorError("disabled")
        if self.gate.locked():
            raise TutorError("busy")
        async with self.gate:
            if self.idle:
                self.idle.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await self.idle
                self.idle = None
            try:
                chosen = self.profile_for(req)
                if chosen != self.profile:
                    await self._stop()
                    self.profile = chosen
                async with httpx.AsyncClient(
                    base_url=f"http://127.0.0.1:{PORT}",
                    trust_env=False,
                    follow_redirects=False,
                    timeout=80,
                ) as client:
                    try:
                        await self._start(client)
                    except TutorError as exc:
                        if (
                            exc.code != "gpu_busy"
                            or not self.allow_spare
                            or req.model_choice != "automatic"
                            or chosen != self.default_profile
                        ):
                            raise
                        # Never interrupt another application to obtain the second GPU.
                        self.profile = "qwen3.5-9b-q6_k"
                        try:
                            self._model()
                        except TutorError:
                            self.profile = chosen
                            raise exc from None
                        await self._start(client)
                    self.phase = "thinking"
                    payload = {
                        "model": self.profile,
                        "messages": messages(req),
                        "stream": False,
                        "temperature": 0.2,
                        "max_tokens": {"concise": 550, "balanced": 1400, "detailed": 2300}[
                            response_plan(req)
                        ],
                        "response_format": {
                            "type": "json_schema",
                            "json_schema": {
                                "name": "tutor_reply",
                                "schema": TutorReply.model_json_schema(),
                            },
                        },
                    }
                    fallback = None
                    for attempt in range(2):
                        try:
                            r = await client.post(
                                "/v1/chat/completions",
                                json=payload,
                                headers={"Authorization": f"Bearer {self.secret}"},
                            )
                            r.raise_for_status()
                        except httpx.HTTPError:
                            if fallback is None:
                                raise
                            break
                        try:
                            raw = r.json()["choices"][0]["message"]["content"]
                            result = validate_reply(raw, req)
                        except (ValueError, TypeError, KeyError, IndexError, ValidationError):
                            payload["temperature"] = 0.1
                            continue
                        if not attempt and needs_expansion(req, result):
                            fallback = result
                            payload["messages"][0]["content"] += (
                                " The previous draft was too short. Give a full explanation in "
                                "reply_hu with concrete examples and why each works. "
                                "Put the substance before any follow-up question."
                            )
                            payload["temperature"] = 0.32
                            continue
                        if fallback is None or len(result.reply_hu) > len(fallback.reply_hu):
                            fallback = result
                        break
                    if fallback is None:
                        raise TutorError("invalid_reply")
                    self.phase = "ready"
                    self.idle = asyncio.create_task(self._expire())
                    return fallback
            except asyncio.CancelledError:
                # Closing the owned process cancels active inference and releases GPU memory.
                await self._stop()
                raise
            except TutorError:
                await self._stop()
                raise
            except (httpx.HTTPError, OSError, ValueError):
                await self._stop()
                raise TutorError("unavailable") from None
