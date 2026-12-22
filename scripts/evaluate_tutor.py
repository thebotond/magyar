"""Repeatable, synthetic tutor benchmark. Outputs remain in private local storage.

Automatic exact-replacement checks are deliberately conservative. Open-ended
naturalness, correctness of explanations and pedagogical quality require human review.
"""
import argparse
import asyncio
import csv
import json
import statistics
import time
import unicodedata
from collections import Counter
from pathlib import Path

from adapters.tutor import LocalTutor, TutorError
from api.tutor import TutorRequest

ROOT = Path(__file__).resolve().parents[1]


def normalise(value):
    return " ".join(unicodedata.normalize("NFC", value).casefold().split()).rstrip(".!? ")


def assess(case, reply):
    if reply is None:
        return "failed"
    if case["type"] == "open":
        return "review"
    if case["type"] == "valid":
        return ("pass" if reply.correction is None or reply.correction.kind == "alternative"
                else "fail")
    if not reply.correction or reply.correction.kind != "error":
        return "fail"
    c = reply.correction
    revised = case["message"].replace(c.original, c.revised, 1)
    return "pass" if normalise(revised) in {normalise(e) for e in case["expected"]} else "fail"


async def main(output, pilot=False):
    cases = json.loads((ROOT / "evaluation/hu-tutor-v1.json").read_text())
    if pilot:
        cases = [cases[i] for i in (0,6,12,22,30,36,40,49,55,60,62,66,69,79)]
    out = Path(output).expanduser().resolve()
    if out.is_relative_to(ROOT):
        raise SystemExit("Choose a private output directory outside the checkout.")
    out.mkdir(parents=True, exist_ok=True, mode=0o700)
    model = LocalTutor()
    results = []
    try:
        with (out / "results.jsonl").open("x", encoding="utf-8") as raw:
            for case in cases:
                req = TutorRequest(message=case["message"], **case["settings"])
                start = time.monotonic()
                reply, error = None, None
                try:
                    reply = await model.reply(req)
                except TutorError as exc:
                    error = exc.code
                seconds = time.monotonic() - start
                result = {**case, "seconds": round(seconds, 3), "automatic": assess(case, reply),
                          "error": error, "reply": reply.model_dump() if reply else None,
                          "reply_words": len(reply.reply_hu.split()) if reply else 0}
                results.append(result)
                raw.write(json.dumps(result, ensure_ascii=False)+"\n")
                raw.flush()
                print(case["id"], case["type"], result["automatic"], round(seconds, 2), flush=True)
                if error in {"gpu_busy", "port_busy", "configuration", "disabled"}:
                    break
    finally:
        await model.close()
    counts = Counter(r["automatic"] for r in results)
    groups = {}
    for typ in ("fix","valid","open"):
        items = [r for r in results if r["type"] == typ]
        groups[typ] = dict(Counter(r["automatic"] for r in items))
    summary = {"model": model.profile, "cases": len(results), "planned": len(cases),
               "counts": dict(counts), "by_type": groups,
               "cold_seconds": results[0]["seconds"] if results else None,
               "warm_median_seconds": statistics.median([r["seconds"] for r in results[1:]])
               if len(results)>1 else None,
               "median_reply_words": statistics.median([r["reply_words"] for r in results])
               if results else None, "human_review": "pending"}
    (out/"summary.json").write_text(json.dumps(summary,indent=2), encoding="utf-8")
    with (out/"review.csv").open("x",encoding="utf-8",newline="") as stream:
        fields=["id","type","category","message","expected","automatic","seconds","reply_hu",
                "help_text","correction","suggestions","grammar_0_to_2","naturalness_0_to_2",
                "role_grounding_0_to_2","teaching_0_to_2","length_appropriate_0_to_2","notes"]
        writer=csv.DictWriter(stream,fieldnames=fields)
        writer.writeheader()
        for row in results:
            reply=row["reply"] or {}
            writer.writerow({**{k:row[k] for k in fields[:7]}, **{
                k:json.dumps(reply.get(k),ensure_ascii=False) for k in fields[7:11]
            }})
    print(json.dumps(summary,indent=2),flush=True)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    parser.add_argument("--pilot", action="store_true")
    args=parser.parse_args()
    asyncio.run(main(args.output,args.pilot))
