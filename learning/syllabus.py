"""Read the versioned practice syllabus. Reserved materials are kept on this server."""

from learning.catalog import lesson, rows

LESSONS = {"2-1": lesson(rows("bakery.psv")[0])}


def practice(lesson_id):
    return LESSONS[lesson_id]["items"]


def activities(route, state):
    if route in LESSONS:
        tasks = practice(route)
        return tasks + [tasks[i] for i in state["retry"]]
    if route.startswith("review-") and route[7:] in LESSONS:
        return [practice(route[7:])[i] for i in (0, 3, 5)]
    return []
