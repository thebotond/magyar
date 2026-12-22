"""Only the loopback app origin may submit a bounded JSON request."""
import asyncio
import contextlib

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from adapters.tutor import LocalTutor, TutorError
from api.tutor import TutorRequest

MAX_BODY = 24000


def routes(tutor: LocalTutor, origin: str) -> APIRouter:
    router = APIRouter(prefix="/api/v1/chat")

    @router.get("/status")
    async def status():
        return tutor.status()

    @router.post("")
    async def chat(request: Request):
        if request.headers.get("origin") != origin:
            return JSONResponse({"error": "origin"}, status_code=403)
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return JSONResponse({"error": "invalid_request"}, status_code=415)
        # Bound actual bytes, including chunked bodies. Avoid reflecting Pydantic input errors.
        body = bytearray()
        async for chunk in request.stream():
            if len(body) + len(chunk) > MAX_BODY:
                return JSONResponse({"error": "too_large"}, status_code=413)
            body.extend(chunk)
        try:
            req = TutorRequest.model_validate_json(body)
        except ValidationError:
            return JSONResponse({"error": "invalid_request"}, status_code=422)
        task = asyncio.create_task(tutor.reply(req))
        try:
            async with asyncio.timeout(180):
                while not task.done():
                    if await request.is_disconnected():
                        return JSONResponse({"error": "cancelled"}, status_code=499)
                    await asyncio.sleep(0.15)
                result = task.result()
                return {"model": tutor.profile, "reply": result}
        except TimeoutError:
            return JSONResponse({"error": "timeout"}, status_code=504)
        except TutorError as err:
            code = 409 if err.code in {"busy", "gpu_busy", "port_busy"} else 503
            return JSONResponse({"error": err.code}, status_code=code)
        finally:
            if not task.done():
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task

    return router
