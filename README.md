<p align="center"><img src="web/public/sprig.svg" alt="" width="116"></p>

<h1 align="center">Magyarul</h1>
<p align="center"><em>Nyelv, tájak, történetek.</em><br>Learn Hungarian through conversation, places and stories.</p>

<p align="center">
  <a href="https://github.com/thebotond/magyar/blob/live/OPEN.md"><strong>Open Magyarul · Belépés</strong></a> ·
  <a href="#start">Get started</a> ·
  <a href="docs/images/welcome-hu.png">Magyar nézet</a> ·
  <a href="docs/LEARNER.md">Learner guide</a> ·
  <a href="docs/OPERATIONS.md">Owner runbook</a> ·
  <a href="docs/STATUS.md">Project status</a> ·
  <a href="docs/DECISIONS.md">Design decisions</a>
</p>

![Isten hozott! The welcome page shows a pair of birds, a tulip and eight illustrated destinations.](docs/images/welcome.png)

## Isten hozott!

Sign in with the household password. Pick any of the eight illustrations to begin. The tulip beside **Magyarul** takes you home. Use **EN** or **HU** to change the controls at any time. Your browser remembers that choice.

| English | Magyar | What you can do |
| --- | --- | --- |
| Chat | Beszélgetés | Talk or type with a local AI tutor, listen to Hungarian voices, practise pronunciation, role-play, write and resume saved conversations. |
| Lessons | Leckék | Choose 24 lessons across six units, a placement preview, listening and writing activities, review, unit checks or the reference shelf. |
| Grammar | Nyelvtan | Search 40 chapters and compare 42 verb tables. Explore cases, agreement, word order, focus and clauses. |
| Explore Hungary | Barangolás | Discover 12 cities, historic sites and landscapes, from Szeged to Aggtelek. |
| History | Történelem | Browse 24 accounts from the Honfoglalás to the 2026 election. |
| Culture | Kultúra | Read about traditions, folklore, craft and community life in 14 articles. |
| Arts | Művészetek | Browse 20 articles about music, film, painting and drawing. |
| Cuisine | Konyha | Choose from 13 starters, mains and desserts. Change servings and download a shopping list. |

The [83 articles](docs/LIBRARY.md) have English and Hungarian editions. Listen to the full Hungarian text, search without accents and save private notes. The controls, reading edition and tutor support language can be chosen independently.

**Away from home** · Bookmark [the GitHub launch page](https://github.com/thebotond/magyar/blob/live/OPEN.md). Use the current HTTPS link there. The home PC runs the site and must stay online. Cloudflare handles traffic, including login, chat and audio. After a restart, run `make web-start` on the home PC. See [web access](docs/OPERATIONS.md#open-from-another-device).

**Private pilot.** An adult beginner can use every unit without a language model. The tutor gives draft advice. The course alone marks controlled answers. The 44 letters, twelve grammar notes, listening contrasts, lessons, readings, recipes and two synthetic voices await human review. No qualification or certificate is awarded. See the [current evidence](docs/STATUS.md) and [learner guide](docs/LEARNER.md).

## Start

On the prepared Ubuntu PC, run the following in a terminal. The first launch asks for a household password. Use at least twelve characters and keep it private.

```bash
cd ~/magyarul
make open
```

Open [Magyarul](http://127.0.0.1:8421/). Choose **Lessons**, create a learner and select any unit. **Progress** holds the notebook and personal export. **Chat** starts as a guest. Use **Sign out** when sharing a browser. The Windows launcher is prepared for later use. The private SSH connection has not been installed. See [Windows access and rollback](docs/OPERATIONS.md).

For a fresh installation, use Ubuntu 24.04 x86-64 with Git, Python 3.12 and its venv module, Node 22.12 or later in the 22.x series, npm 10+, Make, curl, GnuPG, systemd user services and iproute2. Allow at least 1 GiB for setup plus space for the optional test browsers. Use your regular account and an empty destination. The private repository requires GitHub access and the first installation needs package registry access.

```bash
git clone git@github.com:thebotond/magyar.git magyarul
cd magyarul
./scripts/setup.sh
make check
# Optional: install the pinned voices, recogniser and fast tutor (about 17 GB of weights)
make speech-setup
make audio
make open
```

Open [http://127.0.0.1:8421](http://127.0.0.1:8421) on that computer. Check `make status` from a second terminal. Use `make stop` to stop the user service and `make model-free` for the model-free edition. A reboot stops the user service.

To use a different free port, run `export MAGYARUL_PORT=8423` before setup and use that port in the URL. No configuration file is required. To override the defaults, copy `.env.example` to `.env`, edit it and run `source .env` in each terminal.

Setup installs the hash-locked Python wheels in `.venv`, uses `npm ci` with the Node lockfile, builds the interface, checks the SQLite application ID and lists candidate model files. Run setup again with the app stopped to rebuild. A missing optional model is harmless. An existing unknown database stops setup.

## Local conversation tutor

The normal user service enables the tutor. For a foreground process use `make tutor-run` and Ctrl+C to stop it. Open [Chat](http://127.0.0.1:8421/#/chat). Choose Conversation, Role-play or Writing desk. Choose **Explain in more detail** under the latest reply to request examples. Adjust the level (A1–B1), explanation language, correction timing and response length (Concise, Adaptive or Detailed). Use **Review my last message** or review a specific turn with delayed feedback. **Revise and retry** fills the composer with a proposed revision. The accent keys insert all nine accented Hungarian letters in both cases. Stop cancels a request and keeps your draft. Download transcript saves an explicit plain-text copy of the dialogue and immediate feedback on your device. Changing between AI modes clears the old exchange; start a new conversation to change the role-play situation.

The automatic preference selects the local Gemma 4 26B A4B QAT Q4 model when present; otherwise it uses the existing Gemma 4 31B IT Q5_K_M. When only one GPU is available, Automatic can use the installed Qwen3.5 9B on the spare card. An explicit profile always takes precedence. Select Fast or Larger directly in Chat, or set `MAGYARUL_TUTOR_PROFILE` for the automatic preference. The fast model has a much lower measured warm latency, but neither model is qualified for autonomous language assessment. See the [evaluation](docs/SPEECH_AND_EVALUATION.md). Configure paths through the model manifest and `MAGYARUL_LLAMA_SERVER` in `.env.example`. The prepared PC needs the existing CUDA llama.cpp server with JSON-schema support. Downloads are explicit; inference never calls a remote model.

The app starts its own authenticated llama.cpp process on 127.0.0.1:8422 only after a message is submitted. The fast 26B model requires two idle NVIDIA GPUs with at least 11,500 MiB free apiece, the larger dense profiles require two with at least 14,500 MiB free apiece, and the 9B profile requires one with at least 11,500 MiB free. The tutor declines requests when the hardware or port is busy, and releases its process on cancellation, app shutdown, failure or three minutes of inactivity. The GPU check is advisory and does not reserve GPUs against external applications.

Requests have bounded recent context, structured replies and verbatim-grounded correction spans. No learner content goes to GitHub or a cloud model. The app binds to loopback and requires an authenticated household session for the learner API. The language model can make linguistic or factual mistakes; suggestions are drafts. No model has passed independent Hungarian linguistic qualification.

## Spoken conversations and pronunciation

1. In Chat, expand **Voice settings** and choose Anna or Imre, at slow, normal or faster speed. Select **Read replies aloud** for spoken responses, or click **Listen** below each response.
2. Check the explicit microphone consent control, then press **Speak** and **Finish recording**. Review the locally recognised Hungarian text before sending. To use push-to-talk conversation, also opt in to **Send recognised speech automatically**.
3. Expand **Pronunciation practice** or select **Practise saying this** below a reply. Listen to the editable reference, repeat it, and inspect recognised, differing, missing or extra words. Replay your private take before pressing **Check what I said**. Recognition compares words and cannot measure individual sounds or stress.

Speech models run on the CPU in a separate environment, with recordings processed in memory and discarded. `./scripts/setup_speech.sh` installs the voices and Whisper Turbo only. `make speech-setup` additionally downloads the fast tutor; reserve at least 20 GiB. Use `--medium-whisper` or `--small-whisper` for optional alternate recognisers. See [provenance and evaluation](docs/SPEECH_AND_EVALUATION.md).

## Learner profiles

Open **Learner profile & history**, create a named profile and start a conversation. Completed exchanges and reviews are saved automatically to local SQLite for that profile. Reopen the profile and select any saved conversation to resume it. To keep an existing guest exchange, choose a destination and use **Save this chat** before leaving. Delete individual conversations or an entire profile from the same panel. The household password gives access to every profile on the installation.

## Check locally

| Command | What it does |
| --- | --- |
| `make check` | Run Ruff, Python fixtures with network sockets blocked, TypeScript checks, unit tests and a production build. |
| `make browsers` | Explicitly install Playwright Chromium headless shell and Firefox in the private browser cache. Requires internet on first use. |
| `make e2e` | Run both local browsers against disposable storage on loopback port 18421. |
| `make rehearse` | From a clean Git checkout, clone HEAD locally, run setup twice, compare storage, test an empty model directory and repeat all checks. Needs cached browsers, ports 18420 and 18421 free, and package registry access or populated caches. |
| `make models` | Inspect only the configured local files. No downloads or inference. |
| `make speech-setup` | Explicitly install hash-locked CPU speech dependencies, model files and optional fast tutor. |
| `make evaluate OUTPUT=path` | Run the 80 synthetic tutor items locally and produce a private review sheet. |
| `make tutor-probe` | Run four synthetic language-development cases on the selected local model and release its GPU process. Run only when the app is idle and port 8422 is free. |
| `make status` | Read the running app’s [health endpoint](http://127.0.0.1:8421/health). |
| `make content` | Validate content, revision fingerprints, reserved items and paired texts. |
| `make integration` | Test the authenticated API, simulated adapters, progress, isolation, deletion and recovery. |
| `make backup` | Encrypt and verify the two SQLite databases. Copy the recovery key offline separately. |
| `make pilot` | Use a disposable local browser session to test 30 warm replies, saves and audio starts with the real models. |
| `make release-check SNAPSHOT=path` | Rehearse setup and recovery, verify assets, run the mixed pilot and require human evidence for this commit. |

## Files and boundaries

- `api/` serves the built `web/` interface, `/health`, `/api/v1/grammar` and the optional `/api/v1/chat`, `/api/v1/speech` and `/api/v1/profiles` endpoints. The course API uses one server-marked item at a time. Test keys remain outside the tutor and learner payloads.
- `web/src/navigation.ts` defines the eight sections. Fragment links stay on the same local origin. `content/topics.json` contains the paired article briefs, links, source and rights records. `content/reviews.json` binds approvals to exact content hashes.
- `adapters/inventory.py` reads `models.example.toml` by default. For custom paths, copy the template to `~/.config/magyarul/models.toml`. Optional pins are checked when present. To calculate candidate digests, run `.venv/bin/python -m adapters.inventory --hash` while the PC is idle. Compare them against trusted source records before enabling anything.
- The default database is `~/.local/share/magyarul/magyarul.sqlite3`, or under `$XDG_DATA_HOME/magyarul` if set. The original file has a schema marker only; the adjacent `magyarul-learners.sqlite3` stores profiles, conversations, practice attempts, results, review schedules and notes. Keep private storage, logs, keys and all model binaries outside Git. The web build bundles the fonts and illustrations locally.
- Use only the home PC's loopback interface. A second device can use the password-protected outbound HTTPS connection described above. Reserve port 8422 for Magyarul’s independently managed local tutor. Leave Research OS and its models in place.

## Rollback

Use [the recovery runbook](docs/OPERATIONS.md) to restore a copy alongside the running data. Test the code and content at the snapshot revision before changing the live installation. Keep the backup key separately. See [stage evidence](docs/STATUS.md) and [decisions](docs/DECISIONS.md).

<p align="center"><img src="web/public/tulip.svg" width="32" alt=""></p>
