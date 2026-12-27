"""Dedicated HTTPS ingress for one household. Both listeners stay on loopback."""

import re

import httpx
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import Response
from starlette.routing import Route

from api.access import COOKIE

WEB_COOKIE = "__Host-magyarul"
HEADERS = {"content-type", "range", "if-range", "x-magyarul-request", "x-magyarul-csrf"}
RETURNED = {
    "content-type",
    "content-range",
    "accept-ranges",
    "content-disposition",
    "content-security-policy",
    "permissions-policy",
    "x-content-type-options",
    "referrer-policy",
    "x-robots-tag",
    "x-plays",
    "retry-after",
}
PUBLIC_FILES = re.compile(r"/(?:index\.html|[A-Za-z0-9_-]+\.svg|assets/[\w.-]+|api/v1/[\w./-]+)?")
HOST_PATTERN = r"[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com"


def gateway(host: str, port: int, transport=None):
    if not re.fullmatch(HOST_PATTERN, host) or not 1024 <= port <= 65535 or port == 8422:
        raise ValueError("Unexpected tunnel endpoint")
    target = f"http://127.0.0.1:{port}"

    async def forward(request: Request):
        origin = "https://" + host
        headers = request.headers
        path = request.scope["path"]
        if (
            headers.getlist("host") != [host]
            or headers.getlist("x-forwarded-proto") != ["https"]
            or not PUBLIC_FILES.fullmatch(path)
            or "//" in path
            or ".." in path
            or "/./" in path
        ):
            return Response(status_code=404)
        if headers.getlist("origin") != [origin] and (
            "origin" in headers or request.method not in {"GET", "HEAD"}
        ):
            return Response(status_code=403)
        # A separate client per request avoids sharing a cookie jar between visitors.
        outbound = {key: value for key, value in headers.items() if key in HEADERS}
        if "origin" in headers:
            outbound["origin"] = target
        token = request.cookies.get(WEB_COOKIE, "")
        if re.fullmatch("[a-zA-Z0-9_-]{43}", token):
            outbound["cookie"] = f"{COOKIE}={token}"
        elif path not in {"/", "/index.html", "/api/v1/login"}:
            return Response(status_code=401)
        if path == "/api/v1/login" and request.method != "POST":
            return Response(status_code=405)
        data = bytearray()
        limit = 2048 if path == "/api/v1/login" else 5 * 1024 * 1024
        async for part in request.stream():
            if len(data) + len(part) > limit:
                return Response(status_code=413)
            data.extend(part)
        try:
            async with httpx.AsyncClient(
                transport=transport, trust_env=False, timeout=190
            ) as client:
                result = await client.request(
                    request.method,
                    target + path,
                    params=request.query_params.multi_items(),
                    headers=outbound,
                    content=bytes(data),
                )
        except httpx.HTTPError:
            return Response(status_code=503)
        safe = {k: v for k, v in result.headers.items() if k.lower() in RETURNED}
        safe["cache-control"] = "private, no-store, no-transform"
        safe["cdn-cache-control"] = "no-store"
        safe["strict-transport-security"] = "max-age=86400"
        cookie = result.headers.get("set-cookie", "")
        if cookie.startswith(COOKIE + "="):
            safe["set-cookie"] = WEB_COOKIE + cookie[len(COOKIE) :] + "; Secure"
        return Response(result.content, status_code=result.status_code, headers=safe)

    return Starlette(
        routes=[Route("/{path:path}", forward, methods=["GET", "HEAD", "POST", "PUT", "DELETE"])]
    )
