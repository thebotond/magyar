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
| Chat | Beszélgetés | Talk freely with a local AI tutor, role-play six everyday situations, practise writing or use scripted practice. |
| Lessons | Leckék | Choose Everyday greetings and turn over five cards. Move between them with the arrow keys. |
| Explore Hungary | Barangolás | Visit the Buda Castle Quarter, Hollókő, Hortobágy and Pannonhalma through short notes. |
| History | Történelem | Explore four moments from the foundation of the kingdom to the opening of the border in 1989. |
| Culture | Kultúra | Meet the masked figures of Mohács, join a táncház or discover Matyó embroidery. |
| Arts | Művészetek | Browse a picnic painting, a folk song collection and an animated film. |
| Cuisine | Konyha | Find a soup, a main course, a savoury pastry and a dessert. Reveal an ingredient in English. |

The 18 draft notes include a Hungarian key word and an optional link to the source. The notes are in English regardless of the interface setting. Only an explicit click opens an external site. Bookmark any section or individual topic, or use the browser’s Back button.

The cultural index and cards work without inference. The optional AI tutor is a developmental feature with draft language advice. Chat disappears when you leave the section unless you explicitly download a transcript. The cards are unscored and no learner profile is created. Reviewed lessons and recorded speech remain future work.

## Start

On the prepared home PC, use the existing checkout. If the app is already running, open [Magyarul](http://127.0.0.1:8421/) and refresh.

```bash
cd ~/magyarul
make run
```

For a fresh installation, use Ubuntu 24.04 x86-64 with Git, Python 3.12 and its venv module, Node 22.12 or later in the 22.x series, npm 10+, Make, curl and iproute2. Allow at least 1 GiB for setup plus space for the optional test browsers. Use your regular account and an empty destination. The private repository requires GitHub access and the first installation needs package registry access.

```bash
git clone git@github.com:thebotond/magyar.git magyarul
cd magyarul
./scripts/setup.sh
make check
make run
```

Open [http://127.0.0.1:8421](http://127.0.0.1:8421) on that computer. Check `make status` from a second terminal. Stop the foreground process with Ctrl+C.

To use a different free port, run `export MAGYARUL_PORT=8423` before setup and use that port in the URL. No configuration file is required. To override the defaults, copy `.env.example` to `.env`, edit it and run `source .env` in each terminal.

Setup installs the hash-locked Python wheels in `.venv`, uses `npm ci` with the Node lockfile, builds the interface, checks the SQLite application ID and lists candidate model files. Run setup again with the app stopped to rebuild. A missing optional model is harmless. An existing unknown database stops setup.

## Local conversation tutor

Run `make tutor-run` in place of `make run` to enable the tutor. Open [Chat](http://127.0.0.1:8421/#/chat). Choose Conversation, Role-play, Writing desk or Scripted practice. Adjust the level (A1–B1), explanation language and correction timing. Use **Review my last message** or review a specific turn with delayed feedback. **Revise and retry** fills the composer with a proposed revision. The accent keys insert all nine accented Hungarian letters in both cases. Stop cancels a request and keeps your draft. Download transcript saves an explicit plain-text copy of the dialogue and immediate feedback on your device. Changing between AI modes clears the old exchange; start a new conversation to change the role-play situation.

The default is the existing Gemma 4 31B IT Q5_K_M file, provisionally selected from a small synthetic comparison. Use `MAGYARUL_TUTOR_PROFILE=qwen3.8-27b-ud-q6_k make tutor-run` or `MAGYARUL_TUTOR_PROFILE=qwen3.5-9b-q6_k make tutor-run` to compare the alternatives. Configure the paths through the model manifest and `MAGYARUL_LLAMA_SERVER` in `.env.example`. The prepared PC needs the existing CUDA llama.cpp server with JSON-schema support. There is no automatic download or cloud fallback.

The app starts its own authenticated llama.cpp process on 127.0.0.1:8422 only after a message is submitted. The larger profiles require two idle NVIDIA GPUs with at least 14,500 MiB free apiece; the 9B profile requires one idle GPU with at least 11,500 MiB free. The tutor declines requests when the hardware or port is busy, and releases its process on cancellation, app shutdown, failure or three minutes of inactivity. The GPU check is advisory and does not reserve GPUs against external applications.

Requests have bounded recent context, structured replies and verbatim-grounded correction spans. No learner content, transcript or grade is stored by the API, sent to GitHub or passed to a cloud model. The app is still loopback-only with no user authentication. The language model can make linguistic or factual mistakes; no model has passed the required held-out evaluation and qualified language review. There is no microphone, speech or assessed progression in this release.

## Check locally

| Command | What it does |
| --- | --- |
| `make check` | Run Ruff, Python fixtures with network sockets blocked, TypeScript checks, unit tests and a production build. |
| `make browsers` | Explicitly install Playwright Chromium headless shell and Firefox in the private browser cache. Requires internet on first use. |
| `make e2e` | Run both local browsers against disposable storage on loopback port 18421. |
| `make rehearse` | From a clean Git checkout, clone HEAD locally, run setup twice, compare storage, test an empty model directory and repeat all checks. Needs cached browsers, ports 18420 and 18421 free, and package registry access or populated caches. |
| `make models` | Inspect only the configured local files. No downloads or inference. |
| `make tutor-probe` | Run four synthetic language-development cases on the selected local model and release its GPU process. Run only when the app is idle and port 8422 is free. |
| `make status` | Read the running app’s [health endpoint](http://127.0.0.1:8421/health). |

## Files and boundaries

- `api/` serves the built `web/` interface, `/health`, `/api/v1/greetings` and the optional `/api/v1/chat` endpoints. The optional card deck lives in `content/greetings.v1.json`. No graded keys belong in this response.
- `web/src/navigation.ts` defines the seven sections. Fragment links stay on the same local origin. `web/src/guide.v1.ts` holds the checked source links and key words, with draft annotations in `web/src/notes.ts`.
- `adapters/inventory.py` reads `models.example.toml` by default. For custom paths, copy the template to `~/.config/magyarul/models.toml`. Optional pins are checked when present. To calculate candidate digests, run `.venv/bin/python -m adapters.inventory --hash` while the PC is idle. Compare them against trusted source records before enabling anything.
- The default database is `~/.local/share/magyarul/magyarul.sqlite3`, or under `$XDG_DATA_HOME/magyarul` if set. It has a schema marker only. Keep private storage, logs, keys and all model binaries outside Git. The web build bundles the fonts and illustrations locally.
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
