"""Maintain one GitHub launch page without changing the application checkout."""

import os
import re
import subprocess
from pathlib import Path

from api.gateway import HOST_PATTERN

LINK = Path.home() / ".cache/magyarul/web-url"
REMOTE = "git@github.com:thebotond/magyar.git"
BRANCH = "refs/heads/live"
MARKER = "<!-- Magyarul managed launch page v1 -->"


def git(*arguments, data=None):
    return subprocess.check_output(
        ["git", *arguments],
        input=data,
        env={**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_SSH_COMMAND": "ssh -o BatchMode=yes"},
        timeout=30,
        text=True,
    ).strip()


def previous():
    # Neither an arbitrary fork nor a changed push URL should receive the endpoint.
    for flags in ([], ["--push"]):
        if git("remote", "get-url", *flags, "--all", "origin") != REMOTE:
            raise RuntimeError("Check the GitHub remote before enabling the launch page.")
    tip = git("ls-remote", "--heads", "origin", BRANCH)
    if not tip:
        return "", ""
    ident = tip.split()[0]
    git("fetch", "--quiet", "--no-tags", "--no-write-fetch-head", "origin", BRANCH)
    if git("ls-tree", "--name-only", ident) != "OPEN.md":
        raise RuntimeError("Refusing to replace an unrelated live branch.")
    page = git("show", ident + ":OPEN.md")
    if not page.startswith(MARKER + "\n"):
        raise RuntimeError("The launch page is not managed by Magyarul.")
    return ident, page


def render(url):
    if url and not re.fullmatch("https://" + HOST_PATTERN, url):
        raise ValueError("Unexpected HTTPS address")
    action = (
        f"## [Open Magyarul · Belépés]({url}/)\n\n"
        "Enter the household password on the sign-in screen. The home PC runs the tutor.\n\n"
        "Az otthoni gépen futó alkalmazásba a közös jelszóval léphetsz be."
        if url
        else "## Offline · A webes kapcsolat szünetel"
    )
    return (
        MARKER + "\n\n# Magyarul\n\n" + action + "\n\n"
        "Bookmark this GitHub page. The temporary HTTPS address changes after a restart. "
        "Only use the current version of this page. "
        "Cloudflare handles HTTPS traffic for this connection.\n"
    )


def update(url, closing=""):
    text = render(url)
    parent, old = previous()
    if closing and old != render(closing).strip():
        return
    if old == text.strip():
        return
    blob = git("hash-object", "-w", "--stdin", data=text)
    tree = git("mktree", data=f"100644 blob {blob}\tOPEN.md\n")
    commit = git(
        "commit-tree",
        tree,
        *(["-p", parent] if parent else []),
        "-m",
        "Refresh Magyarul launch link" if url else "Close Magyarul web access",
    )
    # Only a fast-forward can succeed. Do not switch branches or touch the worktree.
    git("push", "--quiet", "origin", commit + ":" + BRANCH)


def publish(url):
    update(url)
    LINK.write_text(url + "\n")


def clear(url):
    if LINK.is_file() and LINK.read_text().strip() == url:
        update("", closing=url)
        LINK.unlink(missing_ok=True)
