"""One loopback origin. No model imports or learner endpoints in the starter page."""

import json
import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from api.storage import ROOT, ready


def port() -> int:
    value = int(os.getenv("MAGYARUL_PORT", "8421"))
    if not 1024 <= value <= 65535 or value == 8422:
        raise ValueError("Choose an unprivileged app port other than 8422.")
    return value


def create_app(db: Path, web: Path = ROOT / "web/dist", app_port: int = 8421) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])
    origin = f"http://127.0.0.1:{app_port}"
    deck = json.loads((ROOT / "content/greetings.v1.json").read_text(encoding="utf-8"))

    @app.middleware("http")
    async def local_only(request: Request, call_next):
        if request.headers.get("origin", origin) != origin:
            return PlainTextResponse("Unrecognised origin.", status_code=403)
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; object-src 'none'; frame-ancestors 'none'; "
            "base-uri 'none'; form-action 'none'"
        )
        response.headers["Permissions-Policy"] = "microphone=(), camera=(), geolocation=()"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/health")
    def health():
        storage = ready(db)
        page = (web / "index.html").is_file()
        ok = storage and page
        return JSONResponse(
            {
                "status": "ok" if ok else "degraded",
                "practice": "ready" if page else "unavailable",
                "lessons": "not_installed",
                "storage": "ready" if storage else "unavailable",
                "tutor": "disabled",
                "speech": "disabled",
            },
            status_code=200 if ok else 503,
        )

    @app.get("/api/v1/greetings")
    def greetings():
        # Public, unscored examples only. No assessment keys in this file.
        return deck

    app.mount("/", StaticFiles(directory=web, html=True), name="web")
    return app
