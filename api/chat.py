"""Only the loopback app origin may submit a bounded JSON request."""
import asyncio
import contextlib
import re

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from adapters.tutor import LocalTutor, TutorError
from api.tutor import TutorRequest

MAX_BODY = 40000


def routes(tutor: LocalTutor, origin: str) -> APIRouter:
    router = APIRouter(prefix="/api/v1/chat")
    active: dict[str, asyncio.Task] = {}

    @router.get("/status")
    async def status():
        return tutor.status()

    @router.post("/cancel")
    async def cancel(request: Request):
        if request.headers.get("origin") != origin:
            return JSONResponse({"error": "origin"}, status_code=403)
        # IDs are random, scoped to one outstanding same-origin request.
        # A cancellation cannot affect another request or an unrelated process.
        ident = request.headers.get("x-magyarul-request", "")
        if not re.fullmatch(r"[0-9a-f]{32}", ident):
            return JSONResponse({"error": "invalid_request"}, status_code=422)
        task = active.get(ident)
        if task is not None and not task.done():
            if not task.cancelling():
                task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await asyncio.shield(task)
        return {"state": "cancelled"}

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
        if req.request_id and req.request_id in active:
            return JSONResponse({"error": "duplicate_request"}, status_code=409)
        model = tutor.profile_for(req) if hasattr(tutor, "profile_for") else tutor.profile
        task = asyncio.create_task(tutor.reply(req))
        if req.request_id:
            active[req.request_id] = task
        try:
            async with asyncio.timeout(180):
                while not task.done():
                    if await request.is_disconnected():
                        return JSONResponse({"error": "cancelled"}, status_code=499)
                    await asyncio.sleep(0.15)
                if task.cancelled():
                    return JSONResponse({"error": "cancelled"}, status_code=499)
                result = task.result()
                return {"model": model, "reply": result}
        except TimeoutError:
            return JSONResponse({"error": "timeout"}, status_code=504)
        except TutorError as err:
            code = 409 if err.code in {"busy", "gpu_busy", "port_busy"} else 503
            return JSONResponse({"error": err.code}, status_code=code)
        finally:
            if not task.done():
                # Do not interrupt an explicit cancellation's GPU cleanup.
                if not task.cancelling():
                    task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await asyncio.shield(task)
            if req.request_id:
                active.pop(req.request_id, None)

    return router
