# jin (进) — Product

Status: discovery done for the feature set (2026-12-11). Content model changed on 2026-12-12: one flat vocabulary bank, words are not grouped. Practice, skills, word states, sign-in and platform decided on 2026-12-12; the tech choice is in the [ADRs](adr/README.md).

## Vision

A Mandarin learning app built around **your own course**. Learners bring what they learn, in class or in daily life (notes, drafts, sentences, word lists, teacher PDFs, textbook photos). jin pulls the vocabulary out of it into one vocabulary bank and turns that bank into daily practice: vocabulary, listening, tones, handwriting, sentence building and spaced reviews. It feels like Duolingo (short, playful, daily) but the content follows the learner's real curriculum, at their level.

Traditional characters and pinyin by default. Simplified and zhuyin supported where feasible. Taiwan Mandarin first (voices, vocabulary), mainland where feasible.

Public app for any learner. Open source or closed and paid: undecided.

## Who it is for

- **Class learner (primary)**: takes Chinese classes (school, private teacher, online), wants practice on the words they just met in class or in daily life, a few minutes a day in short sessions. Example: Marius, true beginner, Taiwan Mandarin, aiming at TOCFL later; speaking and reading first.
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
4. **Skills, not just words.** Each word has three skills, meaning, sound (including tones) and writing, each tracked and scheduled separately.
5. **Local-first.** Works offline and without a server; sync is an option.
6. **Practice is free-form first.** The learner picks the exercise, drawn from the whole vocabulary bank; a guided path comes later.

## Feature map

### Platform
- **Architecture**: backend and frontend separated, with authentication. One React Native codebase, iOS first, Android later. The code is kept web-ready, but there is no desktop or web design for now. Must also ship as an **all-in-one app** with no backend to host (local-only mode).
- **Bring your own AI key** (#50): in all-in-one mode the learner can add their own AI provider key, kept on the device, for import extraction and generation.
- **Local-first data**: all practice works offline on the device; sync across devices when a backend is configured.
- **Accounts & auth** (#4): sign-in with Apple, or with email through a one-time code sent by email (ADR 0002): no password, no reset link. Needed only with a backend, not in all-in-one mode. The Doop design follows this: Enter code and its error state; the Sign up and Forgot password screens are obsolete.
- **Fonts**: system fonts on iOS (SF Pro Rounded, SF Pro, PingFang TC). Nunito and Inter are bundled for the web only. Outfit and Allo are not used.
- **Delete account** (#46): from the Account & sync screen, removes the account, words and progress from every device.
- **Device sync list** (#49): the Account & sync screen lists each signed-in device with its last sync, plus Sync now.
- **Profile & settings**: script (Traditional default / Simplified), romanisation (pinyin default / zhuyin), UI and meaning language, daily goal in items (10, 20 or 40 a day), reminder time, "Add new words automatically" (off by default, #13).

### Content (the learner's vocabulary)
- **Vocabulary bank**: one flat bank of the learner's words, with no grouping by source, tag or folder. Browse, search, edit and delete words; each word shows where it came from (import, manual entry, practice suggestion). Past imports show as a history list. Sentences kept from imports show on the word as example sentences. The app tab is "Vocabulary".
- **Words with several readings**: a word is its characters plus its reading, so 長 cháng (long) and 長 zhǎng (to grow) are two words, each with its own reviews. The reading comes from the dictionary and the context of the import, never from a per-character conversion; an ambiguous reading is flagged in review. Duplicates are checked on characters and reading. Practice uses the stored reading (tones, audio), and shows the pinyin when the bank holds the same characters with two readings. A word whose Taiwan and mainland readings differ (垃圾 lèsè / lājī) is one word, stored in its Taiwan reading.
- **Quick add (manual entry)**: from anywhere in the app, in seconds. Type characters or pinyin; the dictionary suggests word, pinyin and meaning. Words already in the bank are detected.
- **Knowledge import**: the learner imports anything vocabulary can be extracted from (notes, drafts, sentences, word lists, teacher PDFs, textbook photos); AI extracts the vocabulary. Sentences found in an import are kept too (#8): they become example sentences on their words and material for translation and sentence building. Grammar patterns come in v2. Inputs:
  - **Text**: paste or write text.
  - **Photo / screenshot**: OCR, then the same extraction.
  - **PDF**: same pipeline for teacher documents.
- **Background import** (#47): the learner can leave the screen while words are extracted; jin tells them, with a notification if the app is in the background, when the words are ready for review.
- **Review screen**: every extracted word is validated or corrected before it enters the bank. Words already in the bank are recognised and not added twice; low-confidence items are flagged.
- **Reference data**: dictionary (CC-CEDICT, CFDICT for French), Traditional/Simplified conversion (OpenCC), stroke data, TOCFL word lists and frequency.

### Learning engine
- **Spaced repetition** (#12): each word has three skills, meaning, sound (including tones) and writing, each with its own FSRS schedule. The unit of review is a (word, skill) item. Recognition, translation and sentence building update meaning (sentence building, #18, trains the meaning of its target word); listening and tones update sound; handwriting updates writing. Due reviews are computed offline.
- **Level-aware sentence generation**: AI writes sentences from the learner's known words, plus at most one new word (shown with pinyin and meaning), picked from TOCFL/frequency bands near the learner's level. The session end lists the new words met, each with an Add button. A setting, "Add new words automatically", off by default, adds them without asking (#13). The known-word check is done in code (segmentation against the learner's vocabulary bank), never trusted to the model.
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
- **Free practice home** (#23): the streak and today's goal (counted in items), due reviews, then six exercise cards (Recognition, Listening, Tones, Sentences, Handwriting, Translation). Exercises are generated from the whole vocabulary bank, with no filter by group or source, and there are no flashcards. Quick add is reachable from here.
  - **START REVIEW** takes the most overdue (word, skill) items first, up to 15 items or what is left of the daily goal, whichever is smaller, then adds new words, at most 5 new words a day.
  - **Exercise per skill**: meaning is practised with recognition or translation, and with sentence building once the learner knows enough words to build i+1 sentences around the target word; sound with listening or tones, writing with handwriting. Within a session the exercise types rotate, the same word never comes twice in a row, and audio exercises are skipped offline.
  - **An exercise card** starts a session of that exercise only: its due items first, then the weakest words. With nothing due, it offers "Practise anyway".
  - **Sessions** are a fixed 15 items at most; there is no session-length setting. A session ends on Practice done.
  - **Rusty words**: the due-reviews card shows the 3 due words with the lowest recall probability.
  - **All caught up**: shown when nothing is due and the goal is met. The exercise cards stay, so free practice is always available.
- **Reminders** (#24): notifications for due reviews and the streak. The reminder setting lives in Profile; there is no bell on the Practice home.
- **Streak**.
- **Progress per word and for the whole vocabulary** (#26): what is new, learning or known, per skill. The Vocabulary filter is All / New / Learning / Known.
- **Practice these** (#48): the Needs work list on Progress starts a session on those words, reusing the single-exercise session over a word list.

### Later (v2+)
- Starter content (TOCFL lists by level) for cold start and self-learners.
- Sharing words, or the whole vocabulary, with classmates.
- Guided learning path / daily session.
- Grammar patterns from imports.
- More gamification (XP, leagues).
- Android.

## Pedagogy

- Word states (#26): **new** if the word has never been practised; **known** if every one of its skills has been stable for 3 weeks or more; **learning** otherwise. The same rule gives each skill its own state.
- Exercises are picked by skill, not by state: recognition, translation or sentence building for meaning, listening or tones for sound, handwriting for writing (#12, #23).
- FSRS schedules each skill independently: you can read 你好 well and still not write it.
- At most 5 new words a day enter practice, after the due reviews.
- New vocabulary enters the bank through the learner's imports and quick adds, then through i+1 generated sentences, whose new word is offered at the session end (or added automatically if the learner turns that on).

## MVP scope

In: architecture (backend/frontend split, all-in-one mode, local-first, iOS first), auth (Apple, email one-time code), delete account (#46), per-device sync list (#49), bring your own AI key in all-in-one mode (#50), profile & settings, vocabulary bank, quick add, text, photo and PDF import with review, background import with a notification (#47), reference data, FSRS per skill, level-aware generation, TTS, recognition, listening, tones, sentence reconstruction, handwriting, translation, free practice home, Practice these (#48), reminders, streak, progress view, example sentences kept from imports.

Deferred: pronunciation scoring (#22), decided 2026-12-11 after the spike (#21). It reopens when the settling test in [docs/spikes/pronunciation-scoring.md](spikes/pronunciation-scoring.md) passes.

Out (v2+): starter content, sharing with classmates, guided path, XP/leagues, Android, a desktop or web design.

## Open questions

- Business model and license (open source vs paid), tied to AI costs.
- Which AI runs on-device vs on the server, per feature (OCR, extraction, generation, TTS, speech), on cost/performance.
- Stroke data coverage for Traditional characters.

## Discovery log (2026-12-11)

- R1: beginner, three classes in; notes are handwritten notebooks, textbook pages, teacher PDFs; 5-10 min/day, adjustable; likes gamification, left Duolingo for no Traditional and no link to class; TOCFL/HSK later, speaking and reading first.
- R2: public app for anyone, Duolingo-like and general; open source or paid; Taiwan Mandarin; handwriting wanted; streak only to start.
- R3: starter content and class sharing in v2; pinyin + Traditional default, others where feasible; handwriting via canvas only; AI welcome if cost/perf is reasonable.
- R4: pronunciation only with automatic scoring; extraction always reviewed; web alongside mobile; free practice first with notification reminders; i+1 generation at the learner's level.
- R5: spike for pronunciation (consider on-device models like Parakeet); no UX/UI for now, features only; backend/frontend split with auth, plus an all-in-one mode; local-first; create issues for every feature.
- 2026-12-12: words are not grouped. One flat vocabulary bank; imports are knowledge (notes, drafts, sentences, word lists, PDFs, photos) that vocabulary is extracted from, and show only as a history list. Quick add from anywhere. Exercises draw on the whole bank. The app tab becomes "Vocabulary". A word is its characters plus its reading.
- 2026-12-12, later: email sign-in is a one-time email code (ADR 0002), no password or reset link. iOS React Native first, code kept web-ready, no desktop or web design for now. Three skills per word (meaning, sound, writing), each with its own FSRS schedule. START REVIEW takes the most overdue items, up to 15 or what is left of the daily goal (in items), then up to 5 new words a day; fixed 15-item sessions replace "5-10 min, adjustable"; six exercise cards, no flashcards. Rusty words are the 3 due words with the lowest recall probability. No bell; the reminder setting lives in Profile. Word states: new, learning, known. Delete account, the device sync list, background import and bring-your-own AI key join the MVP. Sentence building trains the meaning of its target word, and START REVIEW can pick it once the learner knows enough words for i+1 sentences (#18). The Vocabulary filter is All / New / Learning / Known (#26). "Add new words automatically" is off by default; the session end lists the new words met, each with Add (#13). Imports keep sentences as example sentences and material for translation and sentence building; grammar patterns are v2 (#8). Practice these is MVP, reusing the single-exercise session over a word list (#48). Fonts: system fonts on iOS (SF Pro Rounded, SF Pro, PingFang TC), Nunito and Inter on the web only, Outfit and Allo unused. The Doop design uses email-code sign-in (Enter code and its error state); Sign up and Forgot password are obsolete.
