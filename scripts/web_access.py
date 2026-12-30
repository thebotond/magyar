"""Temporary HTTPS access. No passwords or tunnel credentials are stored in Git."""

import asyncio
import contextlib
import os
import re
import signal
import socket
from pathlib import Path

import httpx
import uvicorn

from api.app import port
from api.gateway import HOST_PATTERN, gateway
from scripts.launch_link import clear, publish

CACHE = Path.home() / ".cache/magyarul"
BINARY = CACHE / "tunnel-bin/cloudflared"


async def confirm(url):
    async with httpx.AsyncClient(timeout=7, trust_env=False) as client:
        attempt = 0
        while True:
            try:
                response = await client.get(url + "/")
                if response.status_code == 200 and 'id="password"' in response.text:
                    for path in ("/api/v1/profiles", "/api/v1/topics", "/folk.svg", "/health"):
                        if (await client.get(url + path)).status_code not in (401, 404):
                            raise RuntimeError("Unexpected anonymous response")
                    return
                detail = f"HTTP {response.status_code}"
            except httpx.HTTPError as exc:
                detail = f"{type(exc).__name__}: {exc}"
            if attempt % 10 == 0:
                print(f"Waiting for public sign-in at {url}: {detail}", flush=True)
            attempt += 1
            await asyncio.sleep(min(15, 2 + attempt // 5))


async def run():
    os.umask(0o077)
    app_port = port()
    probe = os.environ.get("MAGYARUL_WEB_PROBE") == "1"
    async with httpx.AsyncClient(timeout=4, trust_env=False) as c:
        root = f"http://127.0.0.1:{app_port}"
        if not (await c.get(root + "/api/v1/session")).json()["configured"]:
            raise RuntimeError("Set the household password locally first.")
        if (
            'id="password"' not in (await c.get(root + "/")).text
            or (await c.get(root + "/folk.svg")).status_code != 401
        ):
            raise RuntimeError("Password gate is missing.")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        listener.setblocking(False)
        port_number = listener.getsockname()[1]
        proc = await asyncio.create_subprocess_exec(
            str(BINARY),
            "tunnel",
            "--no-autoupdate",
            "--metrics",
            "127.0.0.1:0",
            "--url",
            f"http://127.0.0.1:{port_number}",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
            env={"HOME": str(CACHE / "tunnel-bin"), "PATH": os.environ["PATH"]},
        )
        server = None
        task = None
        drain = None
        url = ""
        try:
            async with asyncio.timeout(55):
                while line := await proc.stdout.readline():
                    match = re.search(
                        r"https://(" + HOST_PATTERN + r")\b", line.decode(errors="replace")
                    )
                    if match:
                        host = match.group(1)
                        break
                else:
                    raise RuntimeError("Tunnel could not obtain an address.")

            async def discard():
                while await proc.stdout.readline():
                    pass

            drain = asyncio.create_task(discard())
            server = uvicorn.Server(
                uvicorn.Config(
                    gateway(host, app_port),
                    access_log=False,
                    log_level="error",
                    proxy_headers=False,
                    server_header=False,
                    timeout_graceful_shutdown=5,
                    limit_concurrency=64,
                )
            )
            # Keep cleanup under this supervisor, including a normal systemctl stop.
            server.capture_signals = contextlib.nullcontext
            task = asyncio.create_task(server.serve(sockets=[listener]))
            url = "https://" + host
            # Preserve the hostname while DNS propagates, but retry a dead connector.
            check = asyncio.create_task(confirm(url))
            try:
                completed, _ = await asyncio.wait(
                    [check, task, drain], return_when=asyncio.FIRST_COMPLETED
                )
                if task in completed or drain in completed:
                    raise RuntimeError("Tunnel closed before the sign-in page became reachable.")
                await check
            finally:
                check.cancel()
                await asyncio.gather(check, return_exceptions=True)
            if probe:
                (CACHE / "probe-url").write_text(url + "\n")
            else:
                await asyncio.to_thread(publish, url)
            print("HTTPS password gate verified", flush=True)
            done, _ = await asyncio.wait([task, drain], return_when=asyncio.FIRST_COMPLETED)
            for ending in done:
                ending.result()
            raise RuntimeError("Tunnel stopped")
        finally:
            if proc.returncode is None:
                proc.terminate()
                try:
                    await asyncio.wait_for(proc.wait(), 5)
                except TimeoutError:
                    proc.kill()
                    await proc.wait()
            if server:
                server.should_exit = True
            if task:
                await asyncio.gather(task, return_exceptions=True)
            if drain:
                drain.cancel()
            if url and not probe:
                await asyncio.to_thread(clear, url)
            if probe:
                (CACHE / "probe-url").unlink(missing_ok=True)


async def main():
    task = asyncio.create_task(run())
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, task.cancel)
    with contextlib.suppress(asyncio.CancelledError):
        await task


if __name__ == "__main__":
    asyncio.run(main())
