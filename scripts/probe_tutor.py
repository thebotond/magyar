"""Small, synthetic development probe; these cases cannot certify teaching quality."""
import asyncio
import time

from adapters.tutor import LocalTutor, TutorError
from api.tutor import TutorRequest

CASES = [
    TutorRequest(message="Két sajtos pogácsákat kérek.", mode="guided", scene="bakery"),
    TutorRequest(message="Kérek két sajtos pogácsát.", mode="guided", scene="bakery"),
    TutorRequest(message="A barátom boltban megy. Helyes ez?", mode="writing"),
    TutorRequest(message="Szeretek főzni. Mi a kedvenc ételed?", mode="free", level="elementary"),
]


async def main():
    model = LocalTutor()
    print("PROFILE", model.profile, flush=True)
    try:
        for case in CASES:
            t = time.monotonic()
            try:
                reply = await model.reply(case)
                print(case.message, round(time.monotonic()-t, 2), reply.model_dump_json(),
                      flush=True)
            except TutorError as err:
                print("FAIL", err.code, flush=True)
                break
    finally:
        await model.close()


if __name__ == "__main__":
    asyncio.run(main())
