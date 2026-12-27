# Decisions

## 22 December 2026 · Stage 0

1. **Separate local project.** Keep one Git repository and one branch per stage. Use a private GitHub remote only with owner authorisation. Disable Actions and check the setting before the first push. Never add workflow files or use hosted or self-hosted CI. Check the exact merge candidate locally before tagging.
2. **One origin.** FastAPI on 127.0.0.1 serves Vite’s built React and TypeScript app. Port 8421 is the default. Port 8422 stays unused. There is no login or remote access in this stage.
3. **Small interactive fixture.** Five unscored draft greetings demonstrate page delivery, accents, keyboard and language controls. They are examples for testing the shell. They confer no credit. A separate English note stays visible in the English reading edition even with Hungarian controls. The original birds and tulip illustration uses the cover’s folk-art direction.
4. **Separate data.** SQLite carries an application ID and schema version. Setup recognises its own file, preserves existing data and declines incompatible files. Use fresh temporary data for tests. No learner account has been created.
5. **Model-free by default.** This build only inspects local paths. The inventory reports presence, optional missing components and requested digests. The tutor and speech engine stay disabled. A header or hash alone cannot qualify a model. Keep the existing model store read-only and avoid duplicate downloads.
6. **Local evidence.** Install locked Python wheels and npm packages during setup. Keep browser installation explicit. Exercise the app with external requests intercepted. Keep raw logs and model fingerprints private. No learner material goes to a hosted model.

## 22 December 2026 · Owner revision to the interface

- Use the owner’s existing private repository `thebotond/magyar`. The app name and home directory remain Magyarul and `~/magyarul`. Actions was disabled before uploading the verified foundation.
- The front page is a welcome with seven choices. Do not start an exercise, select a task or request the card deck on arrival. Keep the original birds and tulip icon. The illustrated links remain legible in English and Hungarian.
- Use same-origin hash links so a copied address or a refresh opens the intended topic without server-side rewrites. Store only the interface setting in browser storage. Chat state belongs to the mounted page and expires when the learner leaves it.
- The reference index is a set of linked factual records. The English notes and Hungarian key words are drafts. Article pairs, voice review, assessed activities and live models still follow the existing stage gates.
- The illustration is original, inspired by Hungarian floral and bird motifs. It makes no claim to reproduce a particular community’s textile. The guide links to sources and uses original annotations. No external images, audio, films or recipe text are bundled.

## 22 December 2026 · Conversation priority

- Implement the owner's requested written local LLM interaction early. Keep the Stage 5 qualification gate open and retain the previous Stage 0 rollback point.
- Use a separately owned, lazy llama.cpp process. Refuse an occupied port or GPUs that already have a compute workload, and never use Research OS endpoints. No model downloads or cloud fallback.
- Select Gemma 4 31B as a provisional default after the synthetic development comparison. Keep the two Qwen profiles configurable. Structured replies and exact-text correction checks constrain the model's output but cannot establish linguistic quality.
- Keep recent context in the browser only and permit intentional transcript export. Cancel abandoned work and unload on idle. No model-based grading or learner profiles; keep the original scripted dialogue available.
- Enable the tutor explicitly with `make tutor-run`. All automated regression checks use fixtures and disposable storage; model probes and the live browser smoke test use synthetic input only.

## 22 December 2026 · Voice and persistent learner interaction

- The owner expressly authorised downloads. Install the two public Piper voices, a pinned Whisper Turbo recogniser and the fast Gemma 26B candidate under Magyarul's own private data directory. Keep the original model store and Research OS services intact. Use hash-locked Python speech wheels and an explicit download command, never runtime downloads.
- Speech uses CPU subprocesses and informed browser consent. No audio recording is written to storage, no voice cloning and no ambient listening. The learner confirms the transcript unless explicitly enabling auto-send. Pronunciation support aligns recognised words with the reference; do not present a phonetic score.
- Use a separate learner SQLite database with its own application identifier, referential integrity, explicit profile selection and revision-checked save. Keep guest history transient. Profiles are not accounts and do not provide remote security; preserve the original foundation database.
- Adaptive responses balance intent and level. The user can opt for concise or detailed replies or select the larger model. Select the faster Gemma provisionally for responsiveness and clearly mark grammar suggestions as draft; the benchmark reveals substantial correction error. Add a narrowly scoped reference for vowel-length questions (including real contrast pairs and vowel inventory), after a live smoke test showed fabricated examples. Length targets depend on the request, rather than truncating a complete answer.
- Keep the synthetic evaluation set separate from actual course/learner data. Record automated exact-match metrics and latency plus a qualified-review rubric. Prompt refinement on v1 makes it a development benchmark, not held-out evidence. No formal stage approval or release tag.

## 27 December 2026 · Whole-project pilot

- Keep the welcome artwork, tulip and seven choices. Progress belongs under Lessons. The adult learner may use any unit. Placement and the check schedule are suggestions.
- Use one private household password and separate saved profiles. Guest conversations are transient unless the learner explicitly saves one. Require recent authentication for personal export and profile deletion. Never place the household password, keys, blind ratings, recordings, backups or weights in Git.
- The owner identified Windows and authorised preparation and testing of SSH configuration only. The launcher and forwarding template remain uninstalled. Use a separate temporary unprivileged daemon for the host rehearsal. No privileged changes or public routes.
- Keep the foundation marker database unchanged. Add lesson tables to the learner file with cascading deletion. Constrain scored checks to the first attempt per form and content version. Use the Europe/London day for reviews. An aid converts a check to practice. Keep all marks independent of inference and treat expression recall as self-report.
- Render fixed audio from paired local voice assets. Use the second set of synthetic voices for a blind comparison only. No personal reference voice is in use. Record only on explicit action. Label word comparisons as transcription feedback.
- Automatic measurements favour the fast Gemma for latency. Retain the larger model as a selectable experiment. Human ratings and approved grounding are still outstanding. An invalid citation or structured response cannot award marks.
- Keep draft pairs visible in this private pilot. Only a complete reviewed hash can enter retrieval. Editorial review, listener tests, Windows acceptance and the unassisted next-day pilot remain human gates. A working development build can be tested before release. Keep the repository private, run every test locally and withhold version tags until the gate passes.

## 27 December 2026 · Stage 08

- The owner chose a fixed GitHub launch page pointing to a temporary Cloudflare HTTPS address. GitHub Pages serves static content only. The home PC handles the password before serving any application files, and the tutor stays on loopback. Keep the repo private and preserve the previous SSH preparation-only decision.
- The named sections now include a searchable grammar guide and 83 self-contained articles with local narration. Sources and rights remain in the editorial records. No vocabulary prompts or teaching tasks appear in these collections. The old flashcard and scripted conversation interfaces were retired. Keep existing notebook entries and old database rows intact.
- Use the next audio directory for the changed catalogue so that the preceding checkout retains its recordings for rollback. Independent human review of the two editions, the recipes and the generated voices remains outstanding.
- Treat explanation requests as substantial by default. Limit recovery to one rewrite, preserve the first valid result if the second fails validation and keep concise greetings short. Automatic mode can use a configured single-card model on an otherwise idle spare GPU. Explicit selections continue to require their specified model.

## 27 December 2026 · Stage 09

- Keep the session cookie at `SameSite=Strict`. After a successful login, check that the server recognises the browser session. If the cookie is missing, explain how to enable cookies for this site.
- Firefox could repeat the external navigation on reload and omit the new cookie. Start a fresh navigation from the sign-in page and preserve the original address, including fragments and browser history. Check both direct visits and visits via an external link using disposable accounts.
