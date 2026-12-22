# Magyarul · Stage 0

**Open as of 22 December 2026.** The local foundation works on the Ubuntu home PC. Private GitHub setup, remote review and release remain open. There is no release tag, deployment, SSH configuration or learner-device test.

## Try the local build

From the prepared checkout on `stage/00-foundation`, run `make run` and visit [http://127.0.0.1:8421](http://127.0.0.1:8421). Try **Show meaning**, press → and switch the controls to **HU**. Close with Ctrl+C. This is an unscored draft, revision 1. It makes no model calls. The [README](../README.md) covers clean installation and rollback.

## Home PC evidence

| Check on 22 December 2026 | Observed result |
| --- | --- |
| System | Ubuntu 24.04.5 LTS x86-64, Ryzen 9 7900X, 62 GiB usable memory, about 148 GiB free on the home volume |
| GPU snapshot | Two RTX 5060 Ti cards, 16,311 MiB each. At inspection, 82 and 18 MiB in use, 0% utilisation and no active compute jobs listed |
| TCP and SSH | OpenSSH active. No listeners on 8421 or 8422 at preflight. The preview used 127.0.0.1:8421. It left both ports free on exit. No SSH changes |
| Toolchain | Python 3.12.3, Node 22.23.5, npm 10.9.9, Git 2.43.0, GNU Make 4.3 |
| Model inventory | Gemma 4 31B IT Q5_K_M (21.06 GiB), Qwen3.8 27B UD-Q6_K (20.47 GiB), Qwen3.5 9B Q6_K (6.95 GiB). GGUF headers checked and local SHA-256 digests recorded privately. No inference or licence sign-off |
| Speech | Piper Anna and Imre absent at the example paths. No voice was downloaded, auditioned or approved |

## Local results

- `make rehearse` on `2845f1c` completed from a fresh local clone. Two setup runs left the temporary database checksum unchanged. An empty home directory reported all five optional candidates missing.
- `make check` passed Ruff, 10 Python tests with IP sockets disabled, TypeScript, 5 UI unit tests and the Vite production build.
- Playwright passed 8 checks across Chromium and Firefox at 1320, 640 and 360 CSS pixels, including keyboard navigation, interface switching, card navigation and retry after a failed request. The desktop and 360 px Chromium screenshots were inspected. No external page request was observed in the navigation cases.
- On `6eda96a` the production page returned HTTP 200, the API returned five cards and `make status` reported ready practice and storage. Tutor and speech were disabled. Lessons were absent. Repeating setup while the preview was running correctly reported the occupied port.
- A narrower viewport tests reflow. A person still needs to check browser zoom at 200%, screen-reader announcements and language naturalness. The partner's computer and network route remain untested.
- For an exact revision, run `git rev-parse HEAD` and `make rehearse`. Keep final command output and fingerprints private under the owner's local state directory. Include only redacted results with a future review.

## Next task

Finish S0 by connecting the authorised private repository. The connected GitHub integration could not create a repository and the home PC’s GitHub CLI authentication failed. No source was pushed. Reauthenticate locally, verify the owner, check again for prior work, and disable Actions before uploading any source. If a repository already exists, inspect its branch and history before integrating. Recheck the reviewed candidate locally before tagging v0.1.0.

After S0, the first feature in S1 is **A pékségben** with reviewed playback, accent entry, one correction per retry and progress that survives a restart. No S1 content has been approved.
