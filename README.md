# Netzwerk neu B1 – Lernbegleiter

An interactive study companion for **Netzwerk neu B1** (Kursbuch + Übungsbuch, Klett), all 12 chapters.
Use it together with your own copy of the books.

**Open the app:** `index.html` (works offline from disk, or via GitHub Pages).

## What's inside
- **Wörter** – every Lernwortschatz entry with English + Persian (فارسی) translation, example sentence and neural German audio
- **Karten** – spaced-repetition flashcards (Leitner boxes), article drill, typing mode
- **Grammatik** – each chapter's grammar explained in English and Persian, with Redemittel
- **Übungen** – 170 checked exercises, each labelled with the matching Übungsbuch exercise
- **Hören** – original listening tracks and dictation
- **Schreiben & Sprechen** – writing tasks with live checklist, speaking tasks with timers and model answers
- **Satzlabor** – sentence building with a word-order (field) diagram
- **Aussprache** – minimal pairs, sound guide for Persian speakers, shadowing
- **Prüfung** – timed B1 mock exam (Lesen, Hören, Schreiben, Sprechen)
- **Fehlerbuch** – automatic mistake notebook with rules and retry training
- **Fortschritt** – retention, skills, activity, backup export/import

Progress is stored in your browser (localStorage). Use *Fortschritt → Export* to back it up.

## Notes
All exercises, texts, dialogues and exam tasks are original practice material written for this app – not official exam questions and not copied from the books. Audio is neural text-to-speech. The books' own recordings: https://www.klett-sprachen.de/netzwerkneu/medienB1

## Rebuilding
```
cd src
python3 validate.py chapters/*.json     # check content
python build_audio.py                   # needs: pip install edge-tts, plus ffmpeg
python3 build.py                        # writes data/*.js and index.html
```
