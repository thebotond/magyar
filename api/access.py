"""One household login. Password changes invalidate all browser sessions."""

import asyncio
import getpass
import hashlib
import json
import os
import secrets
import time
from collections import deque
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import Field

from api.speech import parse
from api.storage import database
from api.tutor import StrictModel

COOKIE = "magyarul_session"
HOURS = 12
UNLOCK = Path(__file__).with_name("unlock.html").read_text(encoding="utf-8")


def derive(value, salt):
    return hashlib.scrypt(
        value.encode(),
        salt=bytes.fromhex(salt),
        n=2**17,
        r=8,
        p=1,
        maxmem=192 * 1024 * 1024,
        dklen=32,
    ).hex()


def save_password(directory: Path, value: str):
    if not 12 <= len(value) <= 256:
        raise ValueError("Choose 12–256 characters.")
    directory.mkdir(exist_ok=True, parents=True, mode=0o700)
    salt = secrets.token_hex(16)
    tmp = directory / ("login-" + secrets.token_hex(12))
    with os.fdopen(os.open(tmp, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as f:
        json.dump({"salt": salt, "digest": derive(value, salt)}, f)
    tmp.replace(directory / "login.json")


class Login(StrictModel):
    password: str = Field(min_length=1, max_length=256)


class Access:
    def __init__(self, path, origin):
        self.path = path.parent / "login.json"
        self.origin = origin
        self.sessions = {}
        self.failures = deque()
        self.lock = asyncio.Lock()

    def configured(self):
        return self.path.is_file() and not self.path.is_symlink()

    def current(self, request):
        token = request.cookies.get(COOKIE, "")
        row = self.sessions.get(token)
        if not row or row["expires"] <= time.monotonic() or not self.configured():
            return None
        if row["version"] != self.path.stat().st_mtime_ns:
            return None
        return row

    def guard(self, request):
        path = request.url.path
        if path == "/health":
            return
        if request.method not in ("GET", "HEAD") and request.headers.get("origin") != self.origin:
            return JSONResponse({"error": "origin"}, 403)
        if path in ("/api/v1/session", "/api/v1/login"):
            return
        row = self.current(request)
        if not row:
            if request.method in ("GET", "HEAD") and path in ("/", "/index.html"):
                nonce = secrets.token_urlsafe(24)
                request.state.unlock_nonce = nonce
                return HTMLResponse(UNLOCK.replace("NONCE", nonce))
            return JSONResponse({"error": "login_required"}, 401)
        if request.method not in ("GET", "HEAD") and not secrets.compare_digest(
            request.headers.get("x-magyarul-csrf", "").encode(), row["csrf"].encode()
        ):
            return JSONResponse({"error": "csrf"}, 403)
        sensitive = path.startswith("/api/v1/me/") or (
            request.method == "DELETE"
            and path.startswith("/api/v1/profiles/")
            and "/conversations/" not in path
        )
        if sensitive and time.monotonic() - row["start"] > 300:
            return JSONResponse({"error": "renew_login"}, 401)

    def routes(self):
        router = APIRouter(prefix="/api/v1")

        @router.get("/session")
        def session(request: Request):
            row = self.current(request)
            return {
                "configured": self.configured(),
                "csrf": row["csrf"] if row else None,
                "remaining": max(0, int(row["expires"] - time.monotonic())) if row else 0,
            }

        @router.post("/login")
        async def login(request: Request):
            data = await parse(request, Login, 2048)
            if not self.configured():
                raise HTTPException(503, "Set a password on the host")
            async with self.lock:
                now = time.monotonic()
                while self.failures and now - self.failures[0] > 60:
                    self.failures.popleft()
                if len(self.failures) >= 5:
                    raise HTTPException(429, "Wait one minute")
                version = self.path.stat().st_mtime_ns
                ref = json.loads(self.path.read_text())
                digest = await asyncio.to_thread(derive, data.password, ref["salt"])
                if not secrets.compare_digest(digest, ref["digest"]):
                    self.failures.append(now)
                    raise HTTPException(401, "Invalid password")
                self.failures.clear()
                self.sessions = {k: v for k, v in self.sessions.items() if v["expires"] > now}
                self.sessions.pop(request.cookies.get(COOKIE, ""), None)
                if len(self.sessions) >= 30:
                    self.sessions.pop(next(iter(self.sessions)))
                token = secrets.token_urlsafe(32)
                csrf = secrets.token_urlsafe(32)
                self.sessions[token] = dict(
                    version=version, csrf=csrf, start=now, expires=now + 3600 * HOURS
                )
                result = JSONResponse({"csrf": csrf})
                result.set_cookie(
                    COOKIE,
                    token,
                    max_age=HOURS * 3600,
                    httponly=True,
                    samesite="strict",
                    path="/",
                )
                return result

        @router.post("/logout")
        def logout(request: Request):
            self.sessions.pop(request.cookies.get(COOKIE, ""), None)
            response = JSONResponse({"signed_out": True})
            response.delete_cookie(COOKIE, path="/")
            return response

        return router


if __name__ == "__main__":
    os.umask(0o077)
    password = getpass.getpass("New Magyarul password (12 or more characters): ")
    if password != getpass.getpass("Repeat password: "):
        raise SystemExit("Passwords differ.")
    save_password(database().parent, password)
    print("Password saved. Sign in again in each browser.")
