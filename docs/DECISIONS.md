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

## Later stages

Begin S1 with the bakery brief on pp. 3–4. Keep the exercise answers and marking on the server. Write the English and Hungarian materials independently from a shared factual brief, and leave them in draft until reviewed. Use approved fixed audio and scripted turns before live models. Store first attempts and retries separately, deduplicate interrupted submissions and test resume after restart.
