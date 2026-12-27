"""Read the versioned practice syllabus. Reserved forms never enter the tutor context."""

from learning.catalog import DOMAINS, Item, lesson, rows

LESSONS = {"2-1": lesson(rows("bakery.psv")[0])}
RESERVED = {}
TRANSFER = {}


def build_unit(unit):
    for index, row in enumerate(rows(f"unit{unit}.psv"), 2 if unit == 2 else 1):
        LESSONS[f"{unit}-{index}"] = lesson(row)
    *bank, transfer = rows(f"test{unit}.psv")
    assert len(bank) == 10
    triples = []
    for i, (spoken, answer, foil1, foil2, spell, prompt, accepted) in enumerate(bank):
        voice = "anna" if (i + unit) % 2 else "imre"
        triples.append(
            [
                Item(
                    "listening",
                    ("Choose the detail you hear.", "Melyik hangzik el?"),
                    (answer,),
                    (answer, foil1, foil2),
                    spoken,
                    voice,
                    kind="listen",
                ),
                Item(
                    "spelling",
                    ("Write the word you hear.", "Írd le a hallott szót!"),
                    (spell,),
                    sound=spell,
                    voice="anna" if voice == "imre" else "imre",
                    kind="dictation",
                ),
                Item(
                    "writing",
                    (
                        "Fill the gap using the word in brackets. " + prompt,
                        "Egészítsd ki a mondatot a zárójelben lévő szó megfelelő alakjával! "
                        + prompt,
                    ),
                    tuple(accepted.split("~")),
                    kind="form",
                ),
            ]
        )
    for index, letter in enumerate("ab"):
        key = f"check-{unit}-{letter}"
        RESERVED[key] = (
            [task for tri in triples[4 * index : 4 * index + 4] for task in tri],
            dict(zip(DOMAINS, triples[8 + index], strict=True)),
        )
    TRANSFER["transfer-" + str(unit)] = [
        Item("writing", tuple(transfer[1:]), tuple(transfer[0].split("~")))
    ]


for number in range(1, 7):
    build_unit(number)


def practice(lesson_id):
    return LESSONS[lesson_id]["items"]


def activities(route, state):
    if route in LESSONS:
        tasks = practice(route)
        return tasks + [tasks[i] for i in state["retry"]]
    if route.startswith("review-") and route[7:] in LESSONS:
        return [practice(route[7:])[i] for i in (0, 3, 5)]
    if route in RESERVED:
        base, spare = RESERVED[route]
        return [
            spare[state["replaced"][str(i)]] if str(i) in state["replaced"] else item
            for i, item in enumerate(base)
        ]
    if route in TRANSFER:
        return TRANSFER[route]
    if route == "placement":
        return [
            Item(
                "listening",
                ("What greeting do you hear?", "Melyik köszönést hallod?"),
                ("Jó estét!",),
                ("Jó estét!", "Jó napot!", "Szia!"),
                "Jó estét!",
                "anna",
                kind="listen",
            ),
            Item("writing", ("I am Dani. Dani …", "Bemutatkozol. Dani …"), ("vagyok",)),
            Item(
                "spelling",
                ("Write the word.", "Mi hangzik el?"),
                ("körte",),
                sound="körte",
                voice="imre",
                kind="dictation",
            ),
            Item(
                "writing",
                ("Where am I? In the bank. A … vagyok. (bank)", "Hol vagyok? A … vagyok. (bank)"),
                ("bankban",),
            ),
            Item(
                "listening",
                ("Which day?", "Melyik napon?"),
                ("kedden",),
                ("hétfőn", "kedden", "szerdán"),
                "Kedden találkozunk.",
                kind="listen",
            ),
            Item(
                "writing",
                ("At five. … találkozunk. (öt)", "Mikor találkozunk? … találkozunk. (öt)"),
                ("ötkor",),
            ),
        ]
    return []


def reserved_audio():
    for main, spare in RESERVED.values():
        for item in [*main, *spare.values()]:
            if item.sound:
                yield item.sound
    for item in activities("placement", {}):
        if item.sound:
            yield item.sound
