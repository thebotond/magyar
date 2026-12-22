# Magyarul · Stage 0

The private repository is [thebotond/magyar](https://github.com/thebotond/magyar). GitHub Actions was disabled before the first push. Keep all checks on the home PC or intended learner device. The app is available only on the host's loopback address.

## Welcome page · 22 December 2026

The owner chose a general welcome page with seven independent destinations. Open [Magyarul](http://127.0.0.1:8421/), select a section, then use the logo to return home. The mobile menu and desktop header let you switch sections. [Setup and rollback](../README.md#start) are documented in the README.

- **Chat** offers a scripted practice exchange. No language model, microphone, recording, account or conversation storage is enabled.
- **Lessons** opens a chooser. Only selecting [Everyday greetings](http://127.0.0.1:8421/#/lessons/greetings) requests the original five cards.
- **Explore Hungary, History, Culture, Arts and Cuisine** provide 18 draft English notes with Hungarian terms, bookmarks via fragment URLs and direct sources. They are a reference index. Separate, independently written and reviewed editions remain future work.
- The original birds and tulip favicon are preserved. The seven hand-drawn emblems, floral ornament and stitch pattern are local project assets. See the [desktop](images/welcome.png) and [mobile](images/welcome-hu.png) captures.

## Local evidence

On the home PC, the interface at `e88bee6` and test changes at `91b6284` passed `make check` and `./scripts/e2e.sh`. There were 10 Python tests, 9 UI unit tests and 20 browser tests, plus Ruff, TypeScript and the production build. Chromium and Firefox covered all seven links, keyboard use, menu dismissal, browser history, language changes, recovery after a failed card request and all 18 entries at narrow width. The chat test allows only known local assets and fails on message traffic. The welcome test rejects requests to the lesson API.

Inspect the final revision with `git rev-parse HEAD` and repeat `make rehearse` with the test browsers installed. Keep the logs and inventory fingerprints outside Git in the local state directory. A separate visual check covered widths from 320 to 1366 CSS pixels. Screen-reader announcements, native browser zoom and language naturalness still need human review. No learner device, private tunnel or live tutoring has been tested.

## Original foundation inventory

| Check on 22 December 2026 | Observed result |
| --- | --- |
| System | Ubuntu 24.04.5 LTS x86-64, Ryzen 9 7900X, 62 GiB usable memory, about 148 GiB free on the home volume |
| GPU snapshot | Two RTX 5060 Ti cards, 16,311 MiB each. At the initial inspection, 82 and 18 MiB in use, 0% utilisation and no active compute jobs listed |
| TCP and SSH | OpenSSH active. No listeners on 8421 or 8422 at preflight. The running preview uses 127.0.0.1:8421. No SSH changes |
| Toolchain | Python 3.12.3, Node 22.23.5, npm 10.9.9, Git 2.43.0, GNU Make 4.3 |
| Model inventory | Gemma 4 31B IT Q5_K_M (21.06 GiB), Qwen3.8 27B UD-Q6_K (20.47 GiB), Qwen3.5 9B Q6_K (6.95 GiB). GGUF headers checked and local SHA-256 digests recorded privately. No inference or licence sign-off |
| Speech | Piper Anna and Imre absent at the example paths. No voice was downloaded, auditioned or approved |

The earlier foundation at `545ebd0` passed a clean checkout rehearsal and remains the rollback point. It includes the original five cards. No schema migration is required for this interface.

## Next task

Begin the first guided lesson, **A pékségben**, inside Lessons. Prepare the factual brief, independent drafts, approved fixed audio and the correction for a plural noun after a numeral. Keep the welcome page independent of course progress.
