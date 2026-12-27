"""Serve the loopback interface, unscored practice and optional local tutor."""

import json
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from adapters.speech import SpeechEngine
from adapters.tutor import LocalTutor
from api.access import Access
from api.chat import routes
from api.course import routes as course_routes
from api.profiles import ProfileStore
from api.profiles import routes as profile_routes
from api.reference import routes as reference_routes
from api.speech import routes as speech_routes
from api.storage import ROOT, ready
from api.topics import routes as topic_routes


def port() -> int:
    value = int(os.getenv("MAGYARUL_PORT", "8421"))
    if not 1024 <= value <= 65535 or value == 8422:
        raise ValueError("Choose an unprivileged app port other than 8422.")
    return value


def create_app(
    db: Path,
    web: Path = ROOT / "web/dist",
    app_port: int = 8421,
    private: bool = True,
    tutor: LocalTutor | None = None,
    speech: SpeechEngine | None = None,
) -> FastAPI:
    tutor = tutor or LocalTutor()
    speech = speech or SpeechEngine()
    profiles = ProfileStore(db)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        try:
            yield
        finally:
            await tutor.close()

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])
    origin = f"http://127.0.0.1:{app_port}"
    access = Access(db, origin)
    app.include_router(access.routes())
    deck = json.loads((ROOT / "content/greetings.v1.json").read_text(encoding="utf-8"))

    @app.middleware("http")
    async def local_only(request: Request, call_next):
        if request.headers.get("origin", origin) != origin:
            return PlainTextResponse("Unrecognised origin.", status_code=403)
        if request.headers.get("host") != f"127.0.0.1:{app_port}":
            return PlainTextResponse("Unrecognised host", status_code=400)
        denial = access.guard(request) if private else None
        response = denial if denial is not None else await call_next(request)
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; object-src 'none'; frame-ancestors 'none'; "
            "base-uri 'none'; form-action 'none'; media-src 'self' blob:"
        )
        response.headers["Permissions-Policy"] = "microphone=(self), camera=(), geolocation=()"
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
                "lessons": "ready",
                "storage": "ready" if storage else "unavailable",
                "tutor": tutor.status()["state"],
                "speech": "ready" if any(speech.status().values()) else "disabled",
            },
            status_code=200 if ok else 503,
        )

    @app.get("/api/v1/greetings")
    def greetings():
        # Public, unscored examples only. No assessment keys in this file.
        return deck

    app.include_router(routes(tutor, origin))
    app.include_router(speech_routes(speech, origin))
    app.include_router(profile_routes(profiles, origin))
    app.include_router(course_routes(profiles, origin))
    app.include_router(reference_routes())
    app.include_router(topic_routes())
    app.mount("/", StaticFiles(directory=web, html=True), name="web")
    return app
