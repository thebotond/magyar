"""Learner-safe projection of one current task. All marking happens inside SQLite writes."""

import json
import secrets
from datetime import datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import Field

from api.profiles import ident
from api.speech import parse
from api.tutor import StrictModel
from learning import store as clock
from learning.catalog import DOMAINS, GAPS, REVISION, UNITS, options, passed
from learning.clips import audio_key, audio_root, ready_audio
from learning.syllabus import LESSONS, activities


class Start(StrictModel):
    route: str = Field(pattern=r"^[a-z0-9-]{1,40}$")
    repeat: bool = False


class Step(StrictModel):
    token: str = Field(pattern=r"^[0-9a-f]{32}$")
    revision: int
    step: int
    turn: int
    id: str = Field(pattern=r"^[0-9a-f]{32}$")
    op: Literal["submit", "hint", "script", "flag", "solution"]
    answer: str = Field(default="", max_length=350)


class Play(StrictModel):
    token: str = Field(pattern=r"^[0-9a-f]{32}$")
    step: int
    voice: Literal["anna", "imre"] = "anna"
    part: Literal["lead", "main"] = "main"


class Note(StrictModel):
    tag: str = Field(pattern=r"^[a-zA-Z0-9_.-]{1,80}$")
    text: str = Field(max_length=2500)


class Recall(StrictModel):
    tag: str = Field(pattern=r"^[a-zA-Z0-9_.-]{1,80}$")
    due: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    recalled: bool


def fresh():
    return dict(
        step=0,
        turn=0,
        plays=0,
        aided=False,
        tries=0,
        done=False,
        score=[0, 0, 0],
        used=[],
        replaced={},
        unscored=False,
        flagged=[],
        retry=[],
        first=0,
    )


def conflict():
    raise HTTPException(409, "Reload this activity to continue from the last saved step.")


def find(db, profile, token, step):
    row = db.execute("SELECT * FROM runs WHERE profile=? AND token=?", (profile, token)).fetchone()
    if not row or row["revision"] != REVISION:
        conflict()
    state = json.loads(row["state"])
    if state["done"] or state["step"] != step:
        conflict()
    return row["route"], state


def material(route, state):
    tasks = activities(route, state)
    return tasks, state["step"], route.startswith("check-")


def view(route, state, token):
    tasks, i, exam = material(route, state)
    data = {
        "route": route,
        "token": token,
        "revision": REVISION,
        "total": len(tasks),
        **{k: state[k] for k in ("done", "step", "turn", "plays", "aided", "unscored", "first")},
    }
    if exam and not state["done"]:
        data.pop("first")
    if state["done"]:
        data.update(
            score=state["score"], passed=exam and not state["unscored"] and passed(state["score"])
        )
        if route in LESSONS:
            data.update(
                {k: LESSONS[route][k] for k in ("activity", "ending", "model", "note", "gloss")}
            )
        return data
    task = tasks[i]
    data.update(
        prompt=task.prompt,
        domain=task.domain,
        kind=task.kind,
        choices=options(task, token + str(i)),
        voice=task.voice,
        listen=bool(task.sound),
        prelude=bool(task.prelude),
        canHint=bool(task.hint) and not exam,
        available=bool(task.sound and ready_audio(task.sound, task.voice)),
        replaceable=exam and task.domain not in state["used"] and not state["aided"],
    )
    if state.get("hint"):
        data["hint"] = task.hint
    if state.get("script"):
        data["script"] = task.sound
    return data


def outcomes(db, p):
    return {
        r["route"]: {
            "score": json.loads(r["score"]),
            "passed": bool(r["passed"]),
            "stamp": r["stamp"],
        }
        for r in db.execute("SELECT * FROM outcomes WHERE profile=? AND revision=?", (p, REVISION))
    }


def can_start(db, p, route):
    results = outcomes(db, p)
    if route.startswith("check-"):
        unit = route.split("-")[1]
        if route in results:
            return False
        if route.endswith("b"):
            first = results.get(f"check-{unit}-a")
            if first and first["passed"]:
                return False
            if first:
                since = first["stamp"]
                weak = DOMAINS[first["score"].index(min(first["score"]))]
            else:
                # Form A viewed with transcript counts as used, never as a test score.
                run = db.execute(
                    "SELECT state,changed FROM runs WHERE profile=? AND route=? AND revision=?",
                    (p, f"check-{unit}-a", REVISION),
                ).fetchone()
                if not run or not json.loads(run["state"])["done"]:
                    return False
                since, weak = run["changed"], None
            return bool(
                db.execute(
                    """SELECT 1 FROM attempts WHERE profile=? AND (route LIKE ? OR route LIKE ?)
              AND stamp>? AND correct=1 AND (? IS NULL OR domain=?) AND aided=0
              AND revision=? AND first_try=1""",
                    (p, unit + "-%", "review-" + unit + "-%", since, weak, weak, REVISION),
                ).fetchone()
            )
    if route.startswith("transfer-"):
        return any(
            result["passed"]
            and datetime.fromisoformat(result["stamp"]).astimezone(ZoneInfo("Europe/London")).date()
            + timedelta(days=7)
            <= clock.day()
            for key, result in results.items()
            if key.startswith("check-" + route[-1] + "-")
        )
    return True


def remember(db, p, route, state):
    if not state["unscored"] and route.startswith("check-"):
        db.execute(
            "INSERT OR IGNORE INTO outcomes VALUES (?,?,?,?,?,?)",
            (
                p,
                route,
                REVISION,
                json.dumps(state["score"]),
                int(passed(state["score"])),
                clock.instant().isoformat(),
            ),
        )


def independent(route, s):
    # Delayed repeats within the same lesson never become fresh evidence.
    return not s["tries"] and (route not in LESSONS or s["step"] < len(LESSONS[route]["items"]))


def mark(db, p, data, route, s):
    tasks, i, exam = material(route, s)
    item = tasks[i]
    if data.turn != s["turn"] or data.revision != REVISION:
        conflict()
    s["turn"] += 1
    result = {}
    if data.op == "flag":
        if not exam or item.domain in s["used"] or s["aided"]:
            conflict()
        s["used"].append(item.domain)
        s["flagged"].append({"index": i, "answer": data.answer})
        s["replaced"][str(i)] = item.domain
        s.update(plays=0, tries=0)
    elif data.op in ("hint", "script", "solution"):
        if data.op == "script" and not item.sound:
            conflict()
        if data.op == "hint" and (exam or not item.hint):
            conflict()
        if data.op == "solution" and (exam or not s["tries"]):
            conflict()
        if exam:
            s["unscored"] = True
        s["aided"] = True
        if data.op == "solution":
            result["example"] = item.answers[0]
        else:
            s[data.op] = True
    else:
        if not data.answer.strip():
            raise HTTPException(422, "Enter an answer")
        right = item.correct(data.answer)
        if exam and item.sound and not s["unscored"] and not s["plays"]:
            raise HTTPException(422, "Play this item first, or reveal the transcript for practice.")
        first = independent(route, s)
        if first and right and not s["aided"]:
            s["score"][DOMAINS.index(item.domain)] += 1
            s["first"] += 1
        if not exam:
            result.update(correct=right, feedback=item.feedback(data.answer))
            if right:
                result["example"] = data.answer.strip()
        if route in LESSONS or route.startswith("review-"):
            lesson = route.removeprefix("review-")
            clock.schedule(
                db, p, lesson, item.domain, right and first and not s["aided"], clock.day()
            )
            if (
                (not right or s["aided"])
                and i < len(LESSONS[lesson]["items"])
                and i not in s["retry"]
                and route in LESSONS
            ):
                s["retry"].append(i)
        if right or exam or route == "placement" or route.startswith("transfer-"):
            s.update(step=i + 1, tries=0, aided=False, plays=0, hint=False, script=False)
            if s["step"] == len(activities(route, s)):
                s["done"] = True
                remember(db, p, route, s)
        else:
            s["tries"] += 1
    return result


def routes(store, origin):
    router = APIRouter(prefix="/api/v1")
    clock.install(store)

    def check(request):
        if request.headers.get("origin") != origin:
            raise HTTPException(403, "Origin")

    @router.get("/course")
    def course():
        return {
            "revision": REVISION,
            "units": UNITS,
            "lessons": {
                k: {
                    "title": v["title"],
                    "prerequisite": k[0] + "-" + str(int(k[-1]) - 1) if k[-1] != "1" else None,
                }
                for k, v in LESSONS.items()
            },
        }

    @router.get("/today/{profile}")
    def today(profile: str):
        p = ident(profile)
        with store.connect() as db:
            store.require(db, p)
            progress = {
                r["route"]: view(r["route"], json.loads(r["state"]), r["token"])
                for r in db.execute(
                    "SELECT * FROM runs WHERE profile=? AND revision=? ORDER BY changed DESC",
                    (p, REVISION),
                )
            }
            skills = [
                dict(r)
                for r in db.execute(
                    "SELECT lesson,domain,gap,due,days FROM skills WHERE profile=? ORDER BY due",
                    (p,),
                )
            ]
            results = outcomes(db, p)
            checks = {}
            for num in range(1, len(UNITS) + 1):
                unit = str(num)
                b, ret = "check-" + unit + "-b", "transfer-" + unit
                checks[unit] = {
                    "b": can_start(db, p, b),
                    "transfer": can_start(db, p, ret),
                    "eligible": all(
                        progress.get(f"{unit}-{j}", {}).get("done") for j in range(1, 5)
                    )
                    and all(
                        any(
                            r["domain"] == d
                            and r["lesson"].startswith(unit + "-")
                            and r["days"] >= 2
                            for r in skills
                        )
                        for d in DOMAINS
                    ),
                }
            return {
                "date": clock.day(),
                "progress": progress,
                "skills": skills,
                "results": results,
                "checks": checks,
                "cards": {
                    r["tag"]: r["due"]
                    for r in db.execute(
                        "SELECT tag,due FROM cards WHERE profile=? ORDER BY due", (p,)
                    )
                },
                "notes": {
                    r["tag"]: r["text"]
                    for r in db.execute("SELECT tag,text FROM notebook WHERE profile=?", (p,))
                },
                "counts": [
                    dict(r)
                    for r in db.execute(
                        """SELECT domain,count(*) AS total,
                  sum(first_try*correct*(1-aided)) AS unaided,
               sum(aided) AS helped FROM attempts
                  WHERE profile=? AND route NOT LIKE 'check-%'
                  AND json_extract(request,'$.op')='submit' GROUP BY domain""",
                        (p,),
                    )
                ],
            }

    @router.post("/lesson/{profile}")
    async def begin(profile: str, request: Request):
        check(request)
        p = ident(profile)
        data = await parse(request, Start)
        route = data.route
        with store.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            store.require(db, p)
            state = fresh()
            if not activities(route, state):
                raise HTTPException(404, "Unknown activity")
            row = db.execute(
                "SELECT * FROM runs WHERE profile=? AND route=?", (p, route)
            ).fetchone()
            if row and row["revision"] == REVISION:
                previous = json.loads(row["state"])
                if not data.repeat or not previous["done"]:
                    return view(route, previous, row["token"])
                if route.startswith("check-"):
                    state["unscored"] = True
            if not state["unscored"] and not can_start(db, p, route):
                conflict()
            token = secrets.token_hex(16)
            clock.put_run(db, p, route, token, REVISION, state)
            return view(route, state, token)

    @router.post("/attempts/{profile}")
    async def step(profile: str, request: Request):
        check(request)
        p = ident(profile)
        data = await parse(request, Step)
        payload = data.model_dump_json()
        with store.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            store.require(db, p)
            old = db.execute(
                "SELECT request,result FROM attempts WHERE profile=? AND id=?", (p, data.id)
            ).fetchone()
            if old:
                if old["request"] != payload:
                    conflict()
                return json.loads(old["result"])
            route, s = find(db, p, data.token, data.step)
            item = activities(route, s)[s["step"]]
            first, aided = independent(route, s), s["aided"]
            plays = s["plays"]
            extra = mark(db, p, data, route, s)
            saved = {**view(route, s, data.token), **extra}
            clock.put_run(db, p, route, data.token, REVISION, s)
            db.execute(
                "INSERT INTO attempts VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    p,
                    data.id,
                    payload,
                    route,
                    data.token + "-" + str(data.step),
                    REVISION,
                    item.domain,
                    int(first),
                    int(aided),
                    int(data.op == "submit" and item.correct(data.answer)),
                    clock.instant().isoformat(),
                    json.dumps(saved),
                ),
            )
            db.execute("INSERT INTO replays VALUES (?,?,?)", (p, data.id, plays))
            return saved

    @router.post("/listen/{profile}")
    async def listen(profile: str, request: Request):
        check(request)
        p = ident(profile)
        data = await parse(request, Play)
        with store.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            route, s = find(db, p, data.token, data.step)
            item = activities(route, s)[s["step"]]
            exam = route.startswith("check-") and not s["unscored"]
            voice = item.voice if exam else data.voice
            line = item.prelude if data.part == "lead" else item.sound
            if not line or not ready_audio(line, voice):
                raise HTTPException(404, "Clip unavailable")
            if data.part == "main":
                if exam and s["plays"] >= 2:
                    conflict()
                s["plays"] += 1
                clock.put_run(db, p, route, data.token, REVISION, s)
            return FileResponse(
                audio_root() / audio_key(line, voice),
                media_type="audio/wav",
                headers={"X-Plays": str(s["plays"])},
            )

    @router.put("/notebook/{profile}")
    async def note(profile: str, request: Request):
        check(request)
        p = ident(profile)
        d = await parse(request, Note)
        with store.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            store.require(db, p)
            if d.text.strip():
                db.execute(
                    "INSERT OR REPLACE INTO notebook VALUES(?,?,?,?)",
                    (p, d.tag, d.text.strip(), clock.instant().isoformat()),
                )
                if d.tag.startswith(("word.", "chat.")):
                    db.execute(
                        "INSERT OR REPLACE INTO cards VALUES (?,?,?,0)",
                        (p, d.tag, (clock.day() + timedelta(days=1)).isoformat()),
                    )
            else:
                db.execute("DELETE FROM notebook WHERE profile=? AND tag=?", (p, d.tag))
        return {"saved": True}

    @router.post("/recall/{profile}")
    async def recall(profile: str, request: Request):
        """These self-ratings can move a flashcard, never an assessment or a skill."""
        check(request)
        p = ident(profile)
        d = await parse(request, Recall)
        with store.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            store.require(db, p)
            now = clock.day()
            row = db.execute(
                "SELECT gap FROM cards WHERE profile=? AND tag=? AND due=?", (p, d.tag, d.due)
            ).fetchone()
            if not row or d.due > str(now):
                conflict()
            gap = min(row["gap"] + 1, len(GAPS) - 1) if d.recalled else 0
            due = str(now + timedelta(days=GAPS[gap]))
            db.execute(
                "UPDATE cards SET gap=?,due=? WHERE profile=? AND tag=?", (gap, due, p, d.tag)
            )
            return {"due": due}

    @router.post("/me/export/{profile}")
    def download(profile: str, request: Request):
        check(request)
        with store.connect() as db:
            store.require(db, ident(profile))
            return clock.export(db, profile)

    @router.delete("/me/{profile}")
    def remove(profile: str, request: Request):
        check(request)
        store.delete(ident(profile))
        return {"deleted": True}

    return router
