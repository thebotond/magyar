<p align="center"><img src="web/public/sprig.svg" alt="" width="116"></p>

<h1 align="center">Magyarul</h1>
<p align="center"><em>Nyelv, tájak, történetek.</em><br>Learn Hungarian through conversation, places and stories.</p>

<p align="center">
  <a href="#start">Get started</a> ·
  <a href="docs/images/welcome-hu.png">Magyar nézet</a> ·
  <a href="docs/STATUS.md">Project status</a> ·
  <a href="docs/DECISIONS.md">Design decisions</a>
</p>

![Isten hozott! The welcome page shows a pair of birds, a tulip and seven illustrated destinations.](docs/images/welcome.png)

## Isten hozott!

Pick any of the seven illustrations to begin. The tulip beside **Magyarul** takes you home. Use **EN** or **HU** to change the controls at any time. Your browser remembers that choice.

| English | Magyar | What you can do |
| --- | --- | --- |
| Chat | Beszélgetés | Talk or type with a local AI tutor, listen to Hungarian voices, practise pronunciation, role-play, write and resume saved conversations. |
| Lessons | Leckék | Choose Everyday greetings and turn over five cards. Move between them with the arrow keys. |
| Explore Hungary | Barangolás | Visit the Buda Castle Quarter, Hollókő, Hortobágy and Pannonhalma through short notes. |
| History | Történelem | Explore four moments from the foundation of the kingdom to the opening of the border in 1989. |
| Culture | Kultúra | Meet the masked figures of Mohács, join a táncház or discover Matyó embroidery. |
| Arts | Művészetek | Browse a picnic painting, a folk song collection and an animated film. |
| Cuisine | Konyha | Find a soup, a main course, a savoury pastry and a dessert. Reveal an ingredient in English. |

The 18 draft notes include a Hungarian key word and an optional link to the source. The notes are in English regardless of the interface setting. Only an explicit click opens an external site. Bookmark any section or individual topic, or use the browser’s Back button.

The cultural index and cards work without inference. The optional AI tutor is a developmental feature with draft language advice. Guest chat disappears when you leave the section. Select a local learner profile to save conversations, or explicitly download a transcript. The cards are unscored. Reviewed lessons, authenticated remote access and assessed progression remain future work.

## Start

On the prepared home PC, use the existing checkout. If the app is already running, open [Magyarul](http://127.0.0.1:8421/) and refresh.

```bash
cd ~/magyarul
make tutor-run
```

For a fresh installation, use Ubuntu 24.04 x86-64 with Git, Python 3.12 and its venv module, Node 22.12 or later in the 22.x series, npm 10+, Make, curl and iproute2. Allow at least 1 GiB for setup plus space for the optional test browsers. Use your regular account and an empty destination. The private repository requires GitHub access and the first installation needs package registry access.

```bash
git clone git@github.com:thebotond/magyar.git magyarul
cd magyarul
./scripts/setup.sh
make check
# Optional: install the pinned voices, recogniser and fast tutor (about 17 GB of weights)
make speech-setup
make tutor-run
```

Open [http://127.0.0.1:8421](http://127.0.0.1:8421) on that computer. Check `make status` from a second terminal. Stop the foreground process with Ctrl+C. Use `make run` to start the model-free edition.

To use a different free port, run `export MAGYARUL_PORT=8423` before setup and use that port in the URL. No configuration file is required. To override the defaults, copy `.env.example` to `.env`, edit it and run `source .env` in each terminal.

Setup installs the hash-locked Python wheels in `.venv`, uses `npm ci` with the Node lockfile, builds the interface, checks the SQLite application ID and lists candidate model files. Run setup again with the app stopped to rebuild. A missing optional model is harmless. An existing unknown database stops setup.

## Local conversation tutor

Run `make tutor-run` in place of `make run` to enable the tutor. Open [Chat](http://127.0.0.1:8421/#/chat). Choose Conversation, Role-play, Writing desk or Scripted practice. Adjust the level (A1–B1), explanation language, correction timing and response length (Concise, Adaptive or Detailed). Use **Review my last message** or review a specific turn with delayed feedback. **Revise and retry** fills the composer with a proposed revision. The accent keys insert all nine accented Hungarian letters in both cases. Stop cancels a request and keeps your draft. Download transcript saves an explicit plain-text copy of the dialogue and immediate feedback on your device. Changing between AI modes clears the old exchange; start a new conversation to change the role-play situation.

The automatic preference selects the local Gemma 4 26B A4B QAT Q4 model when present; otherwise it uses the existing Gemma 4 31B IT Q5_K_M. Select Fast or Larger directly in Chat, or set `MAGYARUL_TUTOR_PROFILE` for the automatic preference. The fast model has a much lower measured warm latency, but neither model is qualified for autonomous language assessment. See the [evaluation](docs/SPEECH_AND_EVALUATION.md). Configure paths through the model manifest and `MAGYARUL_LLAMA_SERVER` in `.env.example`. The prepared PC needs the existing CUDA llama.cpp server with JSON-schema support. Downloads are explicit; inference never calls a remote model.

The app starts its own authenticated llama.cpp process on 127.0.0.1:8422 only after a message is submitted. The fast 26B model requires two idle NVIDIA GPUs with at least 11,500 MiB free apiece, the larger dense profiles require two with at least 14,500 MiB free apiece, and the 9B profile requires one with at least 11,500 MiB free. The tutor declines requests when the hardware or port is busy, and releases its process on cancellation, app shutdown, failure or three minutes of inactivity. The GPU check is advisory and does not reserve GPUs against external applications.

Requests have bounded recent context, structured replies and verbatim-grounded correction spans. No learner content goes to GitHub or a cloud model. The app remains loopback-only with no user authentication. The language model can make linguistic or factual mistakes; suggestions are drafts. No model has passed independent Hungarian linguistic qualification.

## Spoken conversations and pronunciation

1. In Chat, expand **Voice settings** and choose Anna or Imre, at slow, normal or faster speed. Select **Read replies aloud** for spoken responses, or click **Listen** below each response.
2. Check the explicit microphone consent control, then press **Speak** and **Finish recording**. Review the locally recognised Hungarian text before sending. To use push-to-talk conversation, also opt in to **Send recognised speech automatically**.
3. Expand **Pronunciation practice** or select **Practise saying this** below a reply. Listen to the editable reference, repeat it, and inspect recognised, differing, missing or extra words. This is a speech-recognition comparison, not phoneme scoring or proof of pronunciation accuracy.

Speech models run on the CPU in a separate environment, with recordings processed in memory and discarded. `./scripts/setup_speech.sh` installs the voices and Whisper Turbo only. `make speech-setup` additionally downloads the fast tutor; reserve at least 20 GiB. Use `--medium-whisper` or `--small-whisper` for optional alternate recognisers. See [provenance and evaluation](docs/SPEECH_AND_EVALUATION.md).

## Learner profiles

Open **Learner profile & history**, create a named profile and start a conversation. Completed exchanges and reviews are saved automatically to local SQLite for that profile. Reopen the profile and select any saved conversation to resume it. Guest mode remains unsaved, and switching profiles clears the current guest exchange; export it first if needed. Delete individual conversations or an entire profile from the same panel. Profiles are local convenience identities, not password-protected accounts.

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

## Files and boundaries

- `api/` serves the built `web/` interface, `/health`, `/api/v1/greetings` and the optional `/api/v1/chat`, `/api/v1/speech` and `/api/v1/profiles` endpoints. The optional card deck lives in `content/greetings.v1.json`. No graded keys belong in this response.
- `web/src/navigation.ts` defines the seven sections. Fragment links stay on the same local origin. `web/src/guide.v1.ts` holds the checked source links and key words, with draft annotations in `web/src/notes.ts`.
- `adapters/inventory.py` reads `models.example.toml` by default. For custom paths, copy the template to `~/.config/magyarul/models.toml`. Optional pins are checked when present. To calculate candidate digests, run `.venv/bin/python -m adapters.inventory --hash` while the PC is idle. Compare them against trusted source records before enabling anything.
- The default database is `~/.local/share/magyarul/magyarul.sqlite3`, or under `$XDG_DATA_HOME/magyarul` if set. The original file has a schema marker only; the adjacent `magyarul-learners.sqlite3` stores opt-in text profiles and conversations. Keep private storage, logs, keys and all model binaries outside Git. The web build bundles the fonts and illustrations locally.
- Use only the home PC's loopback interface. Authentication and the restricted connection from another device are future work. Reserve port 8422 for Magyarul’s independently managed local tutor. Leave Research OS and its models in place.

## Rollback

Stop the preview with Ctrl+C. Keep the original checkout and database intact. To try a previously tested Stage 0 revision in isolation, run the following from a Git checkout, replacing the value with the recorded revision.

```bash
revision=545ebd0
git worktree add --detach ../magyarul-rehearsal "$revision"
cd ../magyarul-rehearsal
export MAGYARUL_DATA_DIR="$(mktemp -d)"
export MAGYARUL_PORT=18420
./scripts/setup.sh
make check
make run
```

Use the local URL on port 18420. Stop with Ctrl+C and return to the original checkout in a fresh terminal. Never use this rehearsal to overwrite real progress.

See [stage evidence](docs/STATUS.md) and [decisions](docs/DECISIONS.md). The implementation follows the supplied *Magyarul Project Outline* (22 December 2026), pp. 3, 13 and 15–21.

<p align="center"><img src="web/public/tulip.svg" width="32" alt=""></p>
