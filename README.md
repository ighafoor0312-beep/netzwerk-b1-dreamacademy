# Netzwerk neu B1 – Lernbegleiter

An interactive study companion for **Netzwerk neu B1** (Kursbuch + Übungsbuch, Klett), all 12 chapters.
Use it together with your own copy of the books.

**This app has moved** into the Lernbegleiter (Starten wir! A1, A2 and Netzwerk neu B1 in one app): https://ighafoor0312-beep.github.io/lernbegleiter/?b=nw-b1 — `index.html` redirects there; progress is kept. The old app is still at `classic.html`.

## What's inside
- **Wörter** – every Lernwortschatz entry with English + Dari (دری) translation, example sentence and neural German audio
- **Karten** – spaced-repetition flashcards (Leitner boxes), article drill, typing mode
- **Grammatik** – each chapter's grammar explained in English and Dari, with Redemittel
- **Übungen** – 170 checked exercises, each labelled with the matching Übungsbuch exercise
- **Hören** – original listening tracks and dictation
- **Lesen** – 2 original texts per chapter, tap any word for its English/Dari meaning, true/false, multiple choice and find-the-detail tasks
- **Schreiben & Sprechen** – writing tasks with live checklist and 6-criteria rubric, speaking tasks with timers and model answers
- **Dialog** – guided role-play per chapter: listen, reply in German; the app checks your answer for the key content (a keyword checklist, not a grammar check) and shows a model answer
- **Satzlabor** – sentence building with a word-order (field) diagram
- **Aussprache** – minimal pairs, sound guide for Dari speakers, shadowing
- **Prüfung** – timed B1 mock exam (Lesen, Hören, Schreiben, Sprechen)
- **Fehlerbuch** – automatic mistake notebook with rules and retry training
- **Fortschritt** – 4-stage vocabulary mastery, grammar path (prerequisites), skills, activity, backup with merge/replace import, daily snapshots, printable report

**Buch (book viewer):** open your own Kursbuch/Übungsbuch PDF inside the app. It is stored only in your browser (IndexedDB) and never uploaded; the app jumps to each chapter's pages. The textbooks are © Ernst Klett Sprachen and are not part of this repository.

Progress is stored in your browser (localStorage). Use *Fortschritt → Export* to back it up.

## Notes
All exercises, texts, dialogues and exam tasks are original practice material written for this app – not official exam questions and not copied from the books. Audio is neural text-to-speech. The books' own recordings: https://www.klett-sprachen.de/netzwerkneu/medienB1

## Rebuilding
```
cd src
python3 validate.py chapters/*.json     # check content
python build_audio.py                   # needs: pip install edge-tts, plus ffmpeg
python3 build.py                        # writes data/*.js and classic.html
```

## Automatic checks
Every push runs `.github/workflows/validate.yml`:
- **validate** – all chapter files, generated `data/` + `classic.html` match `src/` (run `python3 build.py` before committing), audio files exist
- **Browser tests** – Playwright (`tests/ui.spec.js`) on desktop and a phone profile: every section renders without errors, navigation, mobile bottom bar, dark mode, mastery-based progress, chapter 12 completion, answer hints, onboarding focus, KI-Tutor answers/quota/network errors (simulated Worker)

Run locally: `npm install && npx playwright install chromium && npx playwright test`
