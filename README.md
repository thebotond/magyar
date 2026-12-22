# Magyarul

A private Hungarian practice app for one English-speaking adult. Stage 0 offers five draft greeting cards. Pick **Show meaning** for a short English explanation, then use **Next** or the arrow keys. **EN** and **HU** change the controls independently of the examples. Tab, Enter and Space work throughout.

There is no scoring or saved progress in this build. It runs without a GPU, a microphone, a tutor or a speech engine. The first planned lesson is **A pékségben** (At the bakery).

## Run on the home PC

The prepared checkout is on the `stage/00-foundation` branch. From the project directory run

```bash
make run
```

Open [http://127.0.0.1:8421](http://127.0.0.1:8421) on that computer. Check `make status` from a second terminal. Stop the foreground process with Ctrl+C. There is no background service or automatic start.

## Install from source

Use Ubuntu 24.04 x86-64 with Python 3.12 and its venv module, Node 22.12+ in the 22.x series, npm 10+, Make, curl and iproute2. Use Git for clone checks. Allow at least 1 GiB for setup and additional space for browser binaries. Run as a regular user in a separate directory. The first installation needs the package registries.

```bash
./scripts/setup.sh
make check
make run
```

For a ZIP extraction that dropped the executable bits, run `chmod +x scripts/*.sh` first. To use a different free port, run `export MAGYARUL_PORT=8423` before setup and use that port in the URL. No configuration file is required. To override the defaults, copy `.env.example` to `.env`, edit it and run `source .env` in each terminal.

Setup installs the hash-locked Python wheels in `.venv`, uses `npm ci` with the Node lockfile, builds the interface, checks the SQLite application ID and lists candidate model files. Run setup again with the app stopped to rebuild. A missing optional model is harmless. An existing unknown database stops setup.

## Check locally

| Command | What it does |
| --- | --- |
| `make check` | Run Ruff, Python fixtures with network sockets blocked, TypeScript checks, unit tests and a production build. |
| `make browsers` | Explicitly install Playwright Chromium headless shell and Firefox in the private browser cache. Requires internet on first use. |
| `make e2e` | Run both local browsers against disposable storage on loopback port 18421. |
| `make rehearse` | From a clean Git checkout, clone HEAD locally, run setup twice, compare storage, test an empty model directory and repeat all checks. Needs cached browsers, ports 18420 and 18421 free, and package registry access or populated caches. |
| `make models` | Inspect only the configured local files. No downloads or inference. |
| `make status` | Read the running app’s [health endpoint](http://127.0.0.1:8421/health). |

## Files and boundaries

- `api/` serves the built `web/` interface, `/health` and `/api/v1/greetings`. The current draft lives in `content/greetings.v1.json`. No graded keys belong in this response.
- `adapters/inventory.py` reads `models.example.toml` by default. For custom paths, copy the template to `~/.config/magyarul/models.toml`. Optional pins are checked when present. To calculate candidate digests, run `.venv/bin/python -m adapters.inventory --hash` while the PC is idle. Compare them against trusted source records before enabling anything.
- The default database is `~/.local/share/magyarul/magyarul.sqlite3`, or under `$XDG_DATA_HOME/magyarul` if set. It has a schema marker only. Keep private storage, logs, keys and all model binaries outside Git. The web build bundles the fonts and illustrations locally.
- Use only the home PC's loopback interface. Authentication and the restricted connection from another device are future work. Keep port 8422 for the future local tutor. Leave Research OS and its models in place.

## Rollback

Stop the preview with Ctrl+C. This first build has no previous app release. Keep the original checkout and database intact. To try a previously tested Stage 0 revision in isolation, run the following from a Git checkout, replacing the value with the recorded revision.

```bash
revision=2845f1c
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
