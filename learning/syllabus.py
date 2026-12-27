"""Read the versioned practice syllabus. Reserved materials are kept on this server."""

from learning.catalog import lesson, rows

LESSONS = {"2-1": lesson(rows("bakery.psv")[0])}


def practice(lesson_id):
    return LESSONS[lesson_id]["items"]
