# Owner runbook

## Local start

Use the Ubuntu checkout under `~/magyarul`. Run `make open` in a terminal. It asks you to set the household password privately on first use, starts the user service if needed and opens the local page on a desktop. Use `make password` to rotate the password. Existing sessions expire on password change, app restart, logout or after twelve hours. Profile removal and personal exports require a sign-in within five minutes. The one household login covers every profile.

The new password takes effect immediately. Leave the running service and tunnel in place. If the browser asks to allow cookies, enable them for the current site and sign in again. When using an embedded browser, open the current link in a separate browser tab.

| Command | Effect |
| --- | --- |
| `make start` | Start a transient user service with local speech and on-demand tutoring. |
| `make stop` | Stop only the service owned by this checkout. |
| `make model-free` | After stopping, start without live inference. Pre-rendered audio, practice, profiles and the library remain usable. |
| `make status` | Check the local health response. Cold means the tutor will load on a request. |
| `./scripts/service.sh status` | Also display the service state and process ID. |
| `make audio` | Rebuild missing or changed speech assets from the installed voices. |
| `make verify-audio` | Check the full catalogue, WAV headers, script identity and model pairs. |
| `make verify-models` | Read the six model files, both voice configurations and Whisper Turbo files. Allow time for tens of GiB of reads. |

The service stops at shutdown. Use `make open` on the next login. Foreground alternatives are `make run` and `make tutor-run`. Use one launch method at a time. No sudo, network listener beyond loopback, other inference service or Research OS configuration is needed. The optional inference child releases both GPUs after three minutes idle. Wait if tools report a busy device. The CPU speech worker runs offline. The app can use existing verified models by read-only path. No weights or personal data belong in Git.

## Open from another device

Use [Open Magyarul](https://github.com/thebotond/magyar/blob/live/OPEN.md) in the private repository. Choose **Open Magyarul · Belépés** there. A person without repository access can use the current direct HTTPS address. Only give it to members of the household. All profiles share the password. Keep the PC online and awake.

The website uses an outbound [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) with a temporary hostname. GitHub hosts a launcher. The frontend, FastAPI, SQLite, speech processing and LLM run on the home PC. Cloudflare terminates HTTPS and can process the password, text and audio in transit. Use the local address when you want to avoid the relay. This temporary service has no uptime guarantee. A very long model request can time out at the edge.

| Command from the main checkout | Effect |
| --- | --- |
| `make web-install` | Download the pinned Linux x86-64 connector if needed. Check its SHA-256 before use. |
| `make web-start` | Start the local service if necessary, then run the outbound connector and check the anonymous HTTPS gate before updating GitHub. |
| `make web-status` | Print the fixed launcher and the current direct address. |
| `make web-stop` | Close the connection and mark the launcher offline. The local app remains available. |
| `make web-probe` | Test a separate Quick Tunnel from Chromium and Firefox with a temporary database, a synthetic password and installed audio. Includes a link from another site. Leaves GitHub unchanged. |

Use `make web-start` after a reboot or if the user service has ended. No boot service or privileged SSH changes are installed. The supervisor can restart a failed connector while the local app is active. The launch file lives on the separate `live` branch. It only contains connection instructions and the temporary address. Updating it requires the existing Git SSH remote and push access to that branch. The updater refuses a different remote or unmanaged files. It never force-pushes. A power or network failure can leave an obsolete link. Use only the latest launcher and compare it with `make web-status` when unsure. Do not use old addresses from commit history.

If startup fails, inspect `journalctl --user -u magyarul-web.service` on the PC. The loopback gateway accepts only the specific HTTPS host, rejects foreign origins, restricts routes and uses Secure, HttpOnly, SameSite cookies. The server sends a small sign-in form before loading the interface or artwork. No port forwarding is required. The model, diagnostic endpoint and the connector’s local metrics stay off the public route. The local [session protection](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) also applies to the web session. The app requires a sign-in within five minutes for export and profile removal.


## Windows private connection · preparation only

The forwarding policy is a template. No account, key, SSH configuration, firewall change or private route has been installed on either computer. Keep this step on hold until the owner explicitly approves configuration. Never expose port 8421, port 8422 or SSH to the public internet for this project.

1. Agree a working private address. At the physical host, verify the Ed25519 fingerprint with `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256`. Compare via an independent trusted channel. No private key leaves either device.
2. On the intended Windows computer, use Windows OpenSSH client and the reviewed [launcher](../access/Magyarul.ps1). The following PowerShell commands prompt for the actual private endpoint and verified fingerprint.

```powershell
$PrivateHost = Read-Host 'Private address'
$Fingerprint = Read-Host 'Verified full SHA256 fingerprint'
.\Magyarul.ps1 -PrivateHost $PrivateHost -Fingerprint $Fingerprint -Prepare
```

3. Keep the passphrase and private key on Windows. Only the file ending in `.pub` is for the owner. The account name is `magyarul-tunnel`. After separate authorisation an administrator must validate the complete effective [Match policy](../access/magyarul-sshd.conf) for this dedicated account and confirm existing admin access is unchanged. No real user should be added in a rehearsal.
4. Once configured, run the same PowerShell command without `-Prepare`. The launcher verifies the fingerprint, checks port ownership and waits for the local health response. Keep the console open. Press Enter to disconnect, then relaunch to reconnect. Sign out independently of tunnel closure.
5. Run `./scripts/check_tunnel.sh` with the application active on 8421. It uses a temporary, unprivileged sshd with disposable keys on loopback. Check positive forwarding, reconnect, unauthenticated rejection, blocked shell, SFTP, model and reverse forwards, and denied access after removing the temporary key. This test cannot verify the learner's route. On the authorised real route repeat the same checks and prove an existing admin session is unaffected. Revoking a key blocks new sessions. Active connections need separate closure.

## Protect, recover and roll back

`make backup` uses SQLite's backup API and verifies both files, foreign keys, full file hashes and row counts. It writes an encrypted, timestamped snapshot under `~/.local/state/magyarul/backups` and verifies an independent restore. The owner-only key lives separately at `~/.config/magyarul/backup.key`. Keep an encrypted offline copy of the key separately from the snapshots. Without it a restore is impossible. The app password, session cookies, raw recordings and model weights are excluded. Keep copies of approved human audio and rights records separately if any are added. A snapshot records the Git revision, content and model catalogue fingerprints and the fixed audio manifest fingerprint.

Example for a snapshot you have chosen, using a new private destination.

```bash
cd ~/magyarul
make backup
read -r -p 'Absolute path of verified .gpg snapshot: ' snapshot
make recovery-rehearsal SNAPSHOT="$snapshot"
destination="$HOME/.local/state/magyarul/recovered-$(date +%s)"
make restore SNAPSHOT="$snapshot" DEST="$destination"
```

The rehearsal uses isolated directories, a fresh clone and the earlier interface at the snapshot commit. It checks that migration, old code and the original rows remain compatible. The current and previous versions share Python dependencies. For later dependency changes, build an environment from the snapshot commit's own lockfile before rollback. Read `restore.json` privately. Never overwrite the live databases. Keep their original directory available.

For recovery, stop the service, take a fresh snapshot of the current files if readable, and restore the chosen snapshot into another directory. Use `git worktree add --detach` with the recorded revision in a separate folder. Set `MAGYARUL_DATA_DIR` to the restored directory before setup. Reapply any later deletion requests, check counts and sample records, verify compatible assets, and set a fresh password before starting an authenticated build. Old builds without authentication are suitable only for isolated recovery. Never forward them. Return to the original directory and compatible code to undo a rehearsal.

Suggested retention is seven daily and four weekly snapshots. This is a manual policy. No scheduler or automatic deletion is installed. A deleted profile can persist in an older encrypted copy until it expires. Store personal exports with the same care.

## Editorial work and release

Use `make content` followed by `.venv/bin/python -m scripts.editor preview buso`. Replace the ID to inspect a topic or use `grammar-focus` for a grammar chapter and `rule-0` to `rule-11` for short notes. Keep the independent briefs and check sources, rights, naturalness, accuracy, accessibility and the audio. Only after actual reviewer decisions, run `scripts.editor publish` through the same module command with the ID and four decision references using `--english`, `--hungarian`, `--rights` and `--independent`. Inspect the resulting register before committing. Editing the source record revokes its retrieval approval. Topic drafts remain readable in the private pilot. Keep protected forms outside retrieval. Increase the numeric course revision when changing exercise content and append the new `scripts.editor.curriculum_hash()` to `content/versions.json`. Preserve previous entries and commits.

Run `make release-check SNAPSHOT="$snapshot"` from the clean candidate with the browsers installed, no competing model service, and a verified snapshot. This runs the fresh checkout checks, content and audio checks, recovery, model hashes, mixed browser session and human evidence gate. The model test uses its own disposable profile and port 18423. No learner material is used. The manual gate alone is `.venv/bin/python -m scripts.release`. It reports each missing item. Record decisions outside Git in `~/.local/state/magyarul/<full-commit>/acceptance.json`. Use the exact commit string under `commit`, paths to the assessed directories under `voice_panel` and `tutor_panel`, and dated reviewer references for each key in `scripts.release.REVIEWS`. Leave unresolved items empty. The release check creates no tags.

For acceptance, the learner connects unassisted, plays both voices, orders an unfamiliar quantity, finds a hint and saves an expression. She reconnects and reviews it the next day. The partner checks a correction and a valid alternative, compares both readings and tries a shared activity away from the screen. The maintainer checks denial of microphone access, model failure, stale versions, a dropped connection, key revocation, restore and rollback. Repeat the 30 warm latency trials on the real private route. Inspect keyboard navigation, 200% browser zoom and a screen reader on the intended device.
