"""Explicitly provision only the two public Supertonic presets used for audition."""

import hashlib
import json
import os
import subprocess
import urllib.request
from pathlib import Path

REV = "3cadd1ee6394adea1bd021217a0e650ede09a323"
REPO = "Supertone/supertonic-3"


def main():
    os.umask(0o077)
    dst = Path.home() / ".local/share/magyarul/audition/model"
    with urllib.request.urlopen(
        f"https://huggingface.co/api/models/{REPO}/revision/{REV}?blobs=true", timeout=30
    ) as r:
        refs = json.load(r)
    if refs["sha"] != REV:
        raise ValueError("Unexpected revision")
    for f in refs["siblings"]:
        name = f["rfilename"]
        if name not in (
            "LICENSE",
            "README.md",
            "config.json",
            "voice_styles/F1.json",
            "voice_styles/M1.json",
        ) and not name.startswith("onnx/"):
            continue
        path = (dst / name).resolve()
        if not path.is_relative_to(dst):
            raise ValueError("Invalid asset")
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)

        def valid(p, entry=f):
            if not p.is_file() or p.stat().st_size != entry["size"]:
                return False
            if "lfs" in entry:
                with p.open("rb") as r:
                    return hashlib.file_digest(r, "sha256").hexdigest() == entry["lfs"]["sha256"]
            # Match ordinary Hub Git objects by their published blob identifiers.
            return (
                subprocess.check_output(["git", "hash-object", str(p)], text=True).strip()
                == entry["blobId"]
            )

        if not valid(path):
            tmp = path.with_suffix(".partial")
            subprocess.run(
                [
                    "curl",
                    "-fLsS",
                    "--retry",
                    "3",
                    "--max-time",
                    "300",
                    "-o",
                    str(tmp),
                    f"https://huggingface.co/{REPO}/resolve/{REV}/{name}",
                ],
                check=True,
            )
            if not valid(tmp):
                raise ValueError(f"Asset does not match {name}")
            tmp.replace(path)
        print(name, "verified", flush=True)


if __name__ == "__main__":
    main()
