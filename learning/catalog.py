"""Versioned teaching material. Only a projected current item crosses the API."""

import hashlib
import random
import unicodedata
from dataclasses import dataclass
from pathlib import Path

CONTENT = Path(__file__).resolve().parents[1] / "content"
UNITS = [
    ("Hello", "Szia!"),
    ("Bakery", "Pékség"),
    ("At home", "Otthon"),
    ("In town", "A városban"),
    ("Dinner", "Vacsora"),
    ("Going out", "Esti program"),
]
DOMAINS = ("listening", "spelling", "writing")
GAPS = (1, 3, 7, 14, 30)
REVISION = 1


def rows(name):
    return [
        line.split("|")
        for line in (CONTENT / name).read_text().splitlines()
        if line and not line.startswith("#")
    ]


def normal(s):
    return (
        " ".join(unicodedata.normalize("NFC", s).strip().casefold().split()).rstrip(".!?").strip()
    )


@dataclass(frozen=True)
class Item:
    domain: str
    prompt: tuple
    answers: tuple
    choices: tuple = ()
    sound: str = ""
    voice: str = "anna"
    prelude: str = ""
    hint: tuple = ()
    kind: str = "write"

    def correct(self, value):
        return normal(value) in {normal(a) for a in self.answers}

    def feedback(self, answer):
        if self.correct(answer):
            return ("Correct.", "Így van!")
        if "pogácsákat" in normal(answer) and "pogácsát" in self.answers[0]:
            return (
                "The number already gives the quantity. Keep the noun singular and use the object ending. Try pogácsát.",
                "A számnév után egyes szám kell. Próbáld így: pogácsát.",
            )
        if self.domain == "spelling":
            a, b = normal(answer), normal(self.answers[0])
            i = next(
                (i for i, (x, y) in enumerate(zip(a, b, strict=False)) if x != y),
                min(len(a), len(b)),
            )
            fix = b[i : i + 1] or "∅"
            got = a[i : i + 1] or "∅"
            return (
                f"Check character {i + 1}. {got} → {fix}. Listen again for length.",
                f"Nézd meg a(z) {i + 1}. betűt! {got} → {fix}. Hallgasd meg újra!",
            )
        return self.hint or (
            "Listen once more and check the key word.",
            "Hallgasd meg újra! Figyelj a kulcsszóra!",
        )


def lesson(row):
    (
        en,
        hu,
        opening,
        variants,
        gloss,
        right,
        wrong,
        other,
        word,
        error,
        tip,
        why,
        transfer,
        meaning,
        change,
        finish,
        activity,
        partner,
    ) = row
    target, *_ = variants.split("~")
    h = (tip, why)
    listen = Item(
        "listening",
        (
            "Listen to the exchange. Which detail did you hear?",
            "Hallgasd meg a párbeszédet! Melyik részlet hangzott el?",
        ),
        (right,),
        (right, wrong, other),
        target,
        "anna",
        opening,
        ("Replay the second speaker.", "Figyeld a második beszélőt!"),
        "listen",
    )
    meaning_item = Item(
        "writing",
        (
            f"Which part fits “{gloss}”?",
            f"Mi illik ebbe a mondatba? {target.replace(right, '…').replace(right[0].upper() + right[1:], '…')}",
        ),
        (right,),
        (right, wrong, other),
        hint=h,
        kind="meaning",
    )
    form = Item(
        "writing",
        (
            "Choose the correct form for this situation. " + gloss,
            "Melyik alak illik a helyzethez? " + opening,
        ),
        (word,),
        (word, error),
        hint=h,
        kind="form",
    )
    spelling = Item(
        "spelling",
        ("Write the word you hear.", "Írd le, amit hallasz!"),
        (word,),
        sound=word,
        voice="imre",
        hint=h,
        kind="dictation",
    )
    write = Item(
        "writing",
        (
            f"Say it in a complete sentence. {gloss}",
            f"Válaszolj egész mondattal! {opening} ({right})",
        ),
        tuple(variants.split("~")),
        hint=h,
    )
    vary = Item("writing", (meaning, change), tuple(transfer.split("~")), hint=h, kind="transfer")
    return {
        "title": (en, hu),
        "note": h,
        "model": target,
        "gloss": gloss,
        "ending": finish,
        "activity": (activity, partner),
        "items": [listen, meaning_item, form, spelling, write, vary],
    }


def options(task, seed):
    items = list(task.choices)
    random.Random(seed).shuffle(items)
    return items


def clip(text, voice):
    return hashlib.sha256(f"1|{voice}|{text}".encode()).hexdigest()


def passed(counts):
    return sum(counts) >= 10 and min(counts) >= 3 and len(counts) == 3


def due_gap(previous, success, different_day):
    if not success:
        return 0
    return min(len(GAPS) - 1, previous + int(different_day))
