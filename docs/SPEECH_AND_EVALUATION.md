# Voice, storage and linguistic evaluation

## Local speech

Magyarul uses Piper Anna and Imre (Hungarian, 22,050 Hz) for the two voices. The speech stack has its own Python environment, entirely separate from the main app and Research OS. It uses CPU inference with Piper 1.9.2, CTranslate2 4.9.4 and faster-whisper 1.2.1. The default recogniser is Whisper large-v3-turbo, using the CT2 conversion with local INT8 computation; medium and small remain optional. The speech worker is a one-shot subprocess and does not connect to the network. It takes audio bytes through stdin and emits JSON or WAV on stdout. It never writes a learner recording to disk. Only the user-confirmed text enters the composer or local conversation, and only the learner's selected profile saves exchanges.

Microphone permission is requested only after the learner checks the explicit consent control and clicks Speak or Repeat phrase. Recording ends on request or after 25 seconds. The API independently permits same-origin requests only, requires the consent header and limits audio to 5 MiB and 30 seconds. The browser shows the transcription for editing before sending by default. Optional **Send recognised speech automatically** and **Read replies aloud** give push-to-talk conversation. There is no ambient listening.

Pronunciation practice plays an editable target phrase and compares the recogniser's output with it using a word-level Levenshtein alignment. Case and punctuation are ignored; Hungarian vowel lengths and accents are retained. The output distinguishes recognised, different, missing and extra words. This is a transcript check and does not measure individual phonemes, stress, fluency or accent. Recognition errors, microphone quality and synthesis errors can all create differences. A native speaker or qualified pronunciation assessor is still required to validate this feedback. Do not use it to grade a learner.

## Model provenance

| Component | Pinned source | Terms reported by source |
| --- | --- | --- |
| Anna and Imre | [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/97f2183611472245675bc257b5849a85ad0e853e/hu/hu_HU) | Repository MIT; both per-voice dataset cards report CC0. Retain the downloaded model cards. |
| Piper | [OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) | GPL engine, installed separately; no weights or engine binaries distributed with this repository |
| Whisper turbo | [mobiuslabsgmbh/faster-whisper-large-v3-turbo](https://huggingface.co/mobiuslabsgmbh/faster-whisper-large-v3-turbo/tree/0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf) | MIT CT2 conversion of [OpenAI Whisper](https://huggingface.co/openai/whisper-large-v3-turbo) |
| Whisper medium and small | [Systran/faster-whisper-medium](https://huggingface.co/Systran/faster-whisper-medium/tree/08e178d48790749d25932bbc082711ddcfdfbc4f) and [small](https://huggingface.co/Systran/faster-whisper-small/tree/536b0662742c02347bc0e980a01041f333bce120) | MIT |
| Fast dialogue | [google/gemma-4-26B-A4B-it-qat-q4_0-gguf](https://huggingface.co/google/gemma-4-26B-A4B-it-qat-q4_0-gguf/tree/d1c082be9cf3c8a514acf63b8761f4b41935842e) | Apache-2.0 as reported by the model repository |

The explicit installer verifies exact upstream revisions and SHA-256 hashes. The GPU model is stored in Magyarul's own model directory. The existing dense model and llama.cpp binary remain read-only references. The original voice dataset and model cards describe provenance; they do not establish naturalness or pronunciation quality. No recording or clone of either learner has been collected.

## Evaluation protocol — developmental, not certifying

The [versioned 80-item corpus](../evaluation/hu-tutor-v1.json) contains original synthetic inputs and reference corrections only. No learner records or real transcripts are used. The benchmark never inserts reference answers into a tutor request. The forty error cases cover numerals, case, direction, vowel harmony, agreement, verb conjugation, possessives and spelling; twenty correct cases test avoidance of false corrections; twenty open-ended prompts test modes, role-play, support and length. The automatic rule applies one returned correction to the original text, normalises Unicode case and terminal punctuation, and compares with the stated reference. Alternate valid corrections may be conservatively marked as a miss; a review sheet lets a qualified Hungarian reviewer adjudicate.

Run from the repository on the home PC, with port 8422 free and GPUs idle:

```bash
MAGYARUL_TUTOR_PROFILE=gemma-4-26b-a4b-qat-q4 make evaluate \
    OUTPUT="$HOME/.local/state/magyarul/hu-v1-new-run"
# Optional head-to-head pilot (14 of the same items)
MAGYARUL_TUTOR=1 MAGYARUL_TUTOR_PROFILE=gemma-4-31b-it-q5_k_m \
    .venv/bin/python -m scripts.evaluate_tutor --pilot \
    --output "$HOME/.local/state/magyarul/hu-v1-dense-new-run"
# Synthetic TTS-to-ASR probe (no real recordings)
.venv/bin/python -m scripts.evaluate_speech \
    --output "$HOME/.local/state/magyarul/speech-new-run" --models medium turbo
```

Output includes raw structured synthetic responses, latency, automatic decisions, aggregate JSON and a CSV for blinded review. Use a new output directory for each run. Review grammar, naturalness, role grounding, pedagogical helpfulness and length independently on 0/1/2 scales, with 0 unacceptable, 1 partly appropriate, and 2 correct/natural. Hide model identity and randomise answer order before asking a reviewer to rate. Reconcile disagreements and record reviewer/date/methodology. An independent held-out corpus and qualified reviewer remain outstanding; the v1 corpus was used for development and prompt refinement.

### Observed development results on the home PC, 22 December 2026

| Test | Initial fast prompt | Refined fast prompt | Final length-guided prompt |
| --- | ---: | ---: | ---: |
| Exact expected single correction (40 error items) | 22/40 | 21/40 | 22/40 |
| Valid input accepted without a false error (20 items) | 18/20 | 20/20 | 19/20 |
| Open requests returning structured responses (20 items) | 20/20 | 20/20 | 20/20 |
| Structured responses, all items | 80/80 | 79/80 | 78/80 |
| Cold first response | 8.661 s | 8.851 s | 8.539 s |
| Median subsequent response | 1.840 s | 1.863 s | 1.928 s |

The refined prompt trades one exact error-case success for improved acceptance of valid inputs. Both prompts missed or incorrectly revised clear errors. The fast model is provisionally selected for responsiveness, not linguistic superiority. The refined fast run produced median 18 Hungarian words for seven adaptive-length open prompts and median 72 words for twelve detailed prompts (different prompt topics, not a paired length experiment). A concise greeting returned nine words. The larger model remains selectable. After applying the same structured-output parsing fix and refined prompt, the matched 14-item pilot gave both models 4/6 exact corrections, 3/3 valid acceptances and five structured open responses. Fast cold/warm median times were 8.851/2.123 s; dense cold/warm median times were 21.390/11.180 s. Warm median speedup was about 5.3 times on this small matched sample. The refined benchmark is a regression reference and does not prove teaching accuracy. The subsequent live test revealed that the model fabricated examples of vowel length. The final prompt supplies real contrast pairs and the correct short/long vowel inventory when that topic is asked, as well as clearer word-length guidance. This narrowly scoped grounding does not prevent other linguistic mistakes. The final run yielded 22/40 exact corrections, 19/20 valid acceptances (one rejected malformed response, no false correction) and 20/20 structured open replies. Two responses failed structural validation after retry. Open responses still require human review; structured success is not a correctness metric.

On ten generated speech clips (two voices × five original phrases; 46 reference words), medium produced 18 word edits (39.1% WER) and turbo produced 15 (32.6% WER). Median CPU recognition times were 4.51 and 5.09 seconds including model load, respectively. Median synthesis took 0.41 seconds. These are small, difficult synthetic round-trip samples including a pangram, not an estimate of WER for a real learner. Turbo was chosen for modestly lower error on this sample; the transcript remains editable. Both voices produced valid WAV audio and actual Chromium MediaRecorder input using a synthetic WAV was transcribed on loopback. No human voice quality sign-off or phonetic scoring claim is made.

## Profiles

Guest conversations do not persist. Creating or choosing a profile explicitly opts into saving completed text exchanges and review feedback. Saved conversations can be resumed, exported or deleted; deleting a profile removes its conversations. The separate SQLite learner database has its own application ID, referential integrity and revision-checked writes. The foundation database is unchanged. The profile selector is a convenience on a trusted local machine, not an authentication system. Do not expose the application to a network or assume separation of local operating-system users. Keep both databases and all evaluation outputs outside Git.
