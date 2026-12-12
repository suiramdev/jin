# jin (进) — Product

Status: discovery done for the feature set (2026-12-11). Content model changed on 2026-12-12: one flat vocabulary bank, words are not grouped. UX/UI and tech choice come next.

## Vision

A Mandarin learning app built around **your own course**. Learners bring what they learn, in class or in daily life (notes, drafts, sentences, word lists, teacher PDFs, textbook photos). jin pulls the vocabulary out of it into one vocabulary bank and turns that bank into daily practice: vocabulary, listening, tones, handwriting, sentence building and spaced reviews. It feels like Duolingo (short, playful, daily) but the content follows the learner's real curriculum, at their level.

Traditional characters and pinyin by default. Simplified and zhuyin supported where feasible. Taiwan Mandarin first (voices, vocabulary), mainland where feasible.

Public app for any learner. Open source or closed and paid: undecided.

## Who it is for

- **Class learner (primary)**: takes Chinese classes (school, private teacher, online), wants practice on the words they just met in class or in daily life, 5-10 min a day. Example: Marius, true beginner, Taiwan Mandarin, aiming at TOCFL later; speaking and reading first.
- **Self-learner (later)**: no class; needs starter content (v2).

## Needs and what other apps miss

- Practice on the learner's own words, seen in class or in daily life, not a fixed generic curriculum.
- Traditional characters as a first-class citizen.
- Importing a page of notes must take about a minute, and adding a single word a few seconds from anywhere in the app, or the vocabulary goes stale and the app loses its point.
- Never drown a beginner in unknown words; introduce new ones one at a time.
- Gamification that keeps the habit (streak) without getting in the way.

## Principles

1. **Bring your own course.** The learner imports knowledge: notes, drafts, sentences, word lists, teacher PDFs, textbook photos, anything vocabulary can be extracted from. The vocabulary goes into one flat bank, and that bank is the content.
2. **Capture in a minute.** Import beats typing; AI extracts, the learner validates. A single word takes seconds, from anywhere in the app.
3. **Known words only, plus one.** Generated material uses known vocabulary and grammar, with at most one new word (i+1).
4. **Skills, not just words.** Each word is tracked separately for meaning, sound/tone and writing.
5. **Local-first.** Works offline and without a server; sync is an option.
6. **Practice is free-form first.** The learner picks the exercise, drawn from the whole vocabulary bank; a guided path comes later.

## Feature map

### Platform
- **Architecture**: backend and frontend separated, with authentication. One codebase for mobile (iOS first, Android later) and web. Must also ship as an **all-in-one app** with no backend to host (local-only mode).
- **Local-first data**: all practice works offline on the device; sync across devices when a backend is configured.
- **Accounts & auth**: sign-in (Apple, email) when using a backend; not needed in all-in-one mode.
- **Profile & settings**: script (Traditional default / Simplified), romanisation (pinyin default / zhuyin), UI and meaning language, daily goal, reminder time.

### Content (the learner's vocabulary)
- **Vocabulary bank**: one flat bank of the learner's words, with no grouping by source, tag or folder. Browse, search, edit and delete words; each word shows where it came from (import, manual entry, practice suggestion). Past imports show as a history list. The app tab is "Vocabulary".
- **Words with several readings**: a word is its characters plus its reading, so 長 cháng (long) and 長 zhǎng (to grow) are two words, each with its own reviews. The reading comes from the dictionary and the context of the import, never from a per-character conversion; an ambiguous reading is flagged in review. Duplicates are checked on characters and reading. Practice uses the stored reading (tones, audio), and shows the pinyin when the bank holds the same characters with two readings. A word whose Taiwan and mainland readings differ (垃圾 lèsè / lājī) is one word, stored in its Taiwan reading.
- **Quick add (manual entry)**: from anywhere in the app, in seconds. Type characters or pinyin; the dictionary suggests word, pinyin and meaning. Words already in the bank are detected.
- **Knowledge import**: the learner imports anything vocabulary can be extracted from (notes, drafts, sentences, word lists, teacher PDFs, textbook photos); AI extracts the vocabulary. Inputs:
  - **Text**: paste or write text.
  - **Photo / screenshot**: OCR, then the same extraction.
  - **PDF**: same pipeline for teacher documents.
- **Review screen**: every extracted word is validated or corrected before it enters the bank. Words already in the bank are recognised and not added twice; low-confidence items are flagged.
- **Reference data**: dictionary (CC-CEDICT, CFDICT for French), Traditional/Simplified conversion (OpenCC), stroke data, TOCFL word lists and frequency.

### Learning engine
- **Spaced repetition**: FSRS, one schedule per word per skill (meaning, sound/tone, writing).
- **Level-aware sentence generation**: AI writes sentences from the learner's known words, plus at most one new word (shown with pinyin and meaning), picked from TOCFL/frequency bands near the learner's level. The new word is suggested to the learner for adding to the vocabulary bank. The known-word check is done in code (segmentation against the learner's vocabulary bank), never trusted to the model.
- **Audio (TTS)**: Taiwan Mandarin voice for words and sentences, cached for offline use.

### Exercises
- **Recognition**: characters -> meaning, meaning -> characters.
- **Listening**: audio -> characters or meaning.
- **Tones**: hear a syllable or word, pick its tones.
- **Sentence reconstruction**: rebuild a sentence from character tiles, optional pinyin help.
- **Handwriting**: canvas (trackpad or touch) with stroke order, guided then from memory, stroke-by-stroke checking.
- **Translation**: words and sentences, both directions.
- **Pronunciation with automatic scoring**: only if scoring is reliable; otherwise the feature is dropped. Gated by a spike: on-device tone scoring from pitch contour, syllable check with speech recognition (on-device models such as Parakeet or Whisper, or cloud).

### Practice & habit
- **Free practice home**: due reviews first, then exercise types. Exercises (flashcards, multiple choice and the others above) are generated from the whole vocabulary bank, with no filter by group or source. Quick add is reachable from here.
- **Reminders**: notifications for due reviews and the streak.
- **Streak**.
- **Progress per word and for the whole vocabulary**: what is known, learning or new, per skill.

### Later (v2+)
- Starter content (TOCFL lists by level) for cold start and self-learners.
- Sharing words, or the whole vocabulary, with classmates.
- Guided learning path / daily session.
- More gamification (XP, leagues).
- Android.

## Pedagogy

- Item states: new -> learning -> known, per skill. Exercises are picked from the state: recognition for new items, listening/tones/recall while learning, handwriting and sentence building once known.
- FSRS schedules each skill independently: you can read 你好 well and still not write it.
- New vocabulary enters the bank through the learner's imports and quick adds, then through i+1 generated sentences, whose new word is suggested for the bank.

## MVP scope

In: architecture (backend/frontend split, all-in-one mode, local-first), auth, profile & settings, vocabulary bank, quick add, text, photo and PDF import with review, reference data, FSRS, level-aware generation, TTS, recognition, listening, tones, sentence reconstruction, handwriting, translation, free practice home, reminders, streak, progress view.

Deferred: pronunciation scoring (#22), decided 2026-12-11 after the spike (#21). It reopens when the settling test in [docs/spikes/pronunciation-scoring.md](spikes/pronunciation-scoring.md) passes.

Out (v2+): starter content, sharing with classmates, guided path, XP/leagues, Android.

## Open questions

- Business model and license (open source vs paid), tied to AI costs.
- Tech: Tauri vs React Native/Expo, from MVP needs (web + iOS from one codebase, handwriting canvas, audio and speech, OCR, local-first sync, all-in-one mode).
- Which AI runs on-device vs on the server, per feature (OCR, extraction, generation, TTS, speech), on cost/performance.
- Stroke data coverage for Traditional characters.
- UX/UI: deliberately not designed yet.
- i+1 new word: whether it can be added to the vocabulary bank automatically, offered as a setting, instead of only suggested (#13).
- Imports: whether sentences and grammar patterns found in imports are kept (as examples, or as input for generation), or only words.

## Discovery log (2026-12-11)

- R1: beginner, three classes in; notes are handwritten notebooks, textbook pages, teacher PDFs; 5-10 min/day, adjustable; likes gamification, left Duolingo for no Traditional and no link to class; TOCFL/HSK later, speaking and reading first.
- R2: public app for anyone, Duolingo-like and general; open source or paid; Taiwan Mandarin; handwriting wanted; streak only to start.
- R3: starter content and class sharing in v2; pinyin + Traditional default, others where feasible; handwriting via canvas only; AI welcome if cost/perf is reasonable.
- R4: pronunciation only with automatic scoring; extraction always reviewed; web alongside mobile; free practice first with notification reminders; i+1 generation at the learner's level.
- R5: spike for pronunciation (consider on-device models like Parakeet); no UX/UI for now, features only; backend/frontend split with auth, plus an all-in-one mode; local-first; create issues for every feature.
- 2026-12-12: words are not grouped. One flat vocabulary bank; imports are knowledge (notes, drafts, sentences, word lists, PDFs, photos) that vocabulary is extracted from, and show only as a history list. Quick add from anywhere. Exercises draw on the whole bank. The app tab becomes "Vocabulary". A word is its characters plus its reading.
