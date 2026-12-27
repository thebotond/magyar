"""Explicit download only, outside the repository. Pin revisions and SHA-256.

The runtime never downloads weights. This command uses public model repositories.
Do not overwrite a previously installed file with an unexpected checksum.
"""
import argparse
import hashlib
import os
import shutil
from pathlib import Path

VOICE_REV = "97f2183611472245675bc257b5849a85ad0e853e"
VOICE_FILES = {
    "anna": (
        "134086669d0c0565672a4d9db812d8a8578d8dfc8f675a3f730456cf535bd1f2",
        "29471452aad97f5d6143c2fe346bf205cb0e42acdb7b6595413695d792efe5e5",
        "c72c488c237fbcf0c931cd6011da3ea55f3ced967811ba4d9e905a9b91a428af",
    ),
    "imre": (
        "bcec8e6e5404baca0fcaf2895da4d02d414d3340b9f80bd94a2112b5c67061ae",
        "76255f7f3e37ef4f8c10a3685ba1b6727647a002e902fcafa2a0e2ee233a05f1",
        "948c1d744bfe1431ad06bcc3aa1e8be2ff275b46c80dda7e8c5d05ae4722bf4c",
    ),
}
WHISPER = {
    "medium": ("08e178d48790749d25932bbc082711ddcfdfbc4f", {
        "model.bin": "9b45e1009dcc4ab601eff815b61d80e60ce3fd8c74c1a14f4a282258286b51ae",
        "config.json": "3622a2ddc41ec0e0fd4e68c13c6830f03b90c38d89aaad184de02c8c642cf807",
        "README.md": "a30144a6232423e5e4e9e17952b5a543a506dc0cb9de02fd9d875d7ec40fef83",
    }),
    "small": ("536b0662742c02347bc0e980a01041f333bce120", {
        "model.bin": "3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671",
        "config.json": "b55496ac7940a7ae47d2c01eab40edfd8701feec1229d9cce3b40014383fb828",
        "README.md": "329373481008c7c38654aff8ecdcf0163c211557cc7ba8e2ef6f2f84b4f75ec8",
    }),
}
TURBO_REV = "0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf"
TURBO_FILES = {
    "model.bin": "e76620f83d5f5b69efd3d87e3dc180c1bd21df9fbebacfd4335e5e1efcc018da",
    "config.json": "b0253ea6c0d3bea6b1e19e91a02acfd3b53f4467362efcb5a3e6b16c9b3a9b7e",
    "tokenizer.json": "297b13372ac43916285644fb9687add3cc62ee2a1adb60da3dc25cc94c1871fd",
    "vocabulary.json": "c69260f2ab26d659b7c398f9a2b2b48ed0df16c3b47d7326782fd9cba71690c1",
    "preprocessor_config.json": "7ccc62c6f2765af1f3b46c00c9b5894426835a05021c8b9c01eecb6dfb542711",
    "README.md": "b3068692728faed23580cce5cd569fc47ff76c690c032b2641ffd5554ea64d8f",
}
TOKEN_FILES = {
    "vocabulary.txt": "34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913",
    "tokenizer.json": "fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab",
}
GEMMA = ("google/gemma-4-26B-A4B-it-qat-q4_0-gguf",
         "d1c082be9cf3c8a514acf63b8761f4b41935842e",
         "gemma-4-26B_q4_0-it.gguf",
         "3eca3b8f6d7baf218a7dd6bba5fb59a56ee25fe2d567b6f5f589b4f697eca51d")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def fetch(repo, revision, filename, destination, sha, staging):
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        if digest(destination) != sha:
            raise RuntimeError(f"Existing checksum mismatch: {destination.name}")
        print("Verified", destination.name, flush=True)
        return
    local_dir = destination.parent if filename == destination.name else staging
    from huggingface_hub import hf_hub_download

    source = Path(hf_hub_download(repo, filename, revision=revision, local_dir=local_dir))
    if digest(source) != sha:
        raise RuntimeError(f"Downloaded checksum mismatch: {filename}")
    if source != destination:
        temp = destination.with_suffix(destination.suffix + ".part")
        shutil.copyfile(source, temp)
        os.replace(temp, destination)
    print("Installed", destination.name, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="~/.local/share/magyarul")
    parser.add_argument("--small-whisper", action="store_true")
    parser.add_argument("--medium-whisper", action="store_true")
    parser.add_argument("--fast-tutor", action="store_true")
    args = parser.parse_args()
    base = Path(args.base).expanduser().resolve()
    if base.is_relative_to(Path(__file__).resolve().parents[1]):
        raise SystemExit("Model files must live outside Git.")
    models, staging = base / "models", base / "speech/downloads"
    for voice, hashes in VOICE_FILES.items():
        names = [f"hu_HU-{voice}-medium.onnx", f"hu_HU-{voice}-medium.onnx.json", "MODEL_CARD"]
        for filename, sha in zip(names, hashes, strict=True):
            fetch("rhasspy/piper-voices", VOICE_REV,
                  f"hu/hu_HU/{voice}/medium/{filename}",
                  models / (filename if filename != "MODEL_CARD" else f"{voice}-MODEL_CARD.txt"),
                  sha, staging)
    for filename, sha in TURBO_FILES.items():
        fetch("mobiuslabsgmbh/faster-whisper-large-v3-turbo", TURBO_REV, filename,
              models / "whisper-turbo" / filename, sha, staging)
    sizes = [size for size, enabled in (("small", args.small_whisper),
                                        ("medium", args.medium_whisper)) if enabled]
    for size in sizes:
        rev, files = WHISPER[size]
        for filename, sha in (files | TOKEN_FILES).items():
            fetch(f"Systran/faster-whisper-{size}", rev, filename,
                  models / f"whisper-{size}" / filename, sha, staging)
    if args.fast_tutor:
        repo, rev, filename, sha = GEMMA
        available = shutil.disk_usage(models).free
        if not (models/filename).exists() and available < 18 * 1024**3:
            raise SystemExit("Allow at least 18 GiB free for the optional tutor.")
        fetch(repo, rev, filename, models / filename, sha, staging)


if __name__ == "__main__":
    main()
