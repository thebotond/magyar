"""Synthetic TTS-to-ASR development probe, not a human pronunciation assessment."""
import argparse
import json
import os
import statistics
import subprocess
import time
from pathlib import Path

from api.speech import compare

ROOT = Path(__file__).resolve().parents[1]
PHRASES = (
    "Jó reggelt! Kérek egy pohár vizet.",
    "Hány órakor indul a vonat Budapestre?",
    "A kertben szép zöld fű nő.",
    "Árvíztűrő tükörfúrógép.",
    "Köszönöm szépen, viszontlátásra!",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    parser.add_argument("--models", nargs="+", choices=["small","medium","turbo"],
                        default=["medium","turbo"])
    args = parser.parse_args()
    output = Path(args.output).expanduser().resolve()
    if output.is_relative_to(ROOT):
        raise SystemExit("Write only to a private directory outside the checkout.")
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    base = Path.home() / ".local/share/magyarul"
    binary = base / "speech/venv/bin/python"
    env = {**os.environ,"HF_HUB_OFFLINE":"1","CUDA_VISIBLE_DEVICES":"",
           "OMP_NUM_THREADS":"6","OPENBLAS_NUM_THREADS":"2"}
    results=[]
    with (output/"results.jsonl").open("x",encoding="utf-8") as handle:
        for voice in ("anna","imre"):
            for phrase in PHRASES:
                t=time.monotonic()
                wav=subprocess.run([str(binary),str(ROOT/"adapters/speech_worker.py"),
                                    "tts",str(base/"models")],
                                   input=json.dumps({"text":phrase,"voice":voice,"speed":1}).encode(),
                                   capture_output=True,check=True,timeout=65,env=env).stdout
                synth=time.monotonic()-t
                for model in args.models:
                    start=time.monotonic()
                    raw=subprocess.run([str(binary),str(ROOT/"adapters/speech_worker.py"),
                                        "asr",str(base/"models")],input=wav,capture_output=True,
                                       check=True,timeout=65,
                                       env={**env,"MAGYARUL_ASR_MODEL":model}).stdout
                    seconds=time.monotonic()-start
                    heard=json.loads(raw)["text"]
                    alignment=compare(phrase,heard)
                    record={"model":model,"voice":voice,"reference":phrase,"heard":heard,
                            "edits":alignment["edits"],"words":alignment["reference_words"],
                            "tts_seconds":round(synth,3),"asr_seconds":round(seconds,3)}
                    results.append(record)
                    handle.write(json.dumps(record,ensure_ascii=False)+"\n")
                    handle.flush()
                    print(model,voice,record["edits"],record["words"],record["asr_seconds"],flush=True)
    summary={}
    for model in args.models:
        rows=[r for r in results if r["model"]==model]
        words=sum(r["words"] for r in rows)
        summary[model]={"clips":len(rows),"word_edits":sum(r["edits"] for r in rows),
                        "reference_words":words,
                        "wer":sum(r["edits"] for r in rows)/words,
                        "median_asr_s":statistics.median(r["asr_seconds"] for r in rows),
                        "median_tts_s":statistics.median(r["tts_seconds"] for r in rows)}
    (output/"summary.json").write_text(json.dumps(summary,indent=2))
    print(json.dumps(summary,indent=2),flush=True)


if __name__=="__main__":
    main()
