"""Read only local candidate files. Presence does not imply approval or teaching quality."""

import argparse
import hashlib
import os
import tomllib
from pathlib import Path

DEFAULT = Path(__file__).resolve().parents[1] / "models.example.toml"


def manifest() -> Path:
    if chosen := os.getenv("MAGYARUL_MANIFEST"):
        return Path(chosen).expanduser()
    local = Path.home() / ".config/magyarul/models.toml"
    return local if local.is_file() else DEFAULT


def inspect(entry: dict, hashes: bool = False) -> str:
    path = Path(entry["path"]).expanduser()
    if not path.is_absolute() or path.suffix not in {".gguf", ".onnx"}:
        raise ValueError("Only absolute local GGUF and ONNX paths are supported.")
    if not path.is_file():
        return "missing (optional)"
    with path.open("rb") as stream:
        header = stream.read(4)
        if len(header) != 4 or (path.suffix == ".gguf" and header != b"GGUF"):
            raise ValueError("Invalid model header.")
        if path.suffix == ".onnx" and not path.with_suffix(".onnx.json").is_file():
            return "missing matching .onnx.json (optional)"
        result = f"present, {path.stat().st_size / 2**30:.2f} GiB"
        # Scanning a whole model can read tens of GiB. Never do it on a health request.
        if hashes or "sha256" in entry:
            stream.seek(0)
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
            if entry.get("sha256", digest) != digest:
                raise ValueError("SHA-256 mismatch.")
            result += f", sha256={digest}"
        return result


def inventory(source: Path, hashes: bool = False) -> list[str]:
    data = tomllib.loads(source.read_text(encoding="utf-8"))
    if data["schema"] != 1 or not data["candidate"]:
        raise ValueError("Expected manifest schema 1 with candidates.")
    return [f"{item['id']}: {inspect(item, hashes)}" for item in data["candidate"]]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hash", action="store_true", help="also hash unpinned files")
    args = parser.parse_args()
    try:
        print(*inventory(manifest(), args.hash), sep="\n")
    except (KeyError, ValueError, TypeError, OSError) as error:
        raise SystemExit(f"Check the model manifest: {error}") from error
