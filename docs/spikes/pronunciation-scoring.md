# Spike: pronunciation scoring (#21)

> **Decision (Marius, 2026-12-11): #22 is deferred from the MVP. Reopen it when the [settling test](#settling-test-next-step-about-a-day) passes.**

- Date: 2026-12-11, revised after the review on #34
- Question: can Taiwan Mandarin pronunciation be scored per syllable and per tone, reliably, at a reasonable cost?
- Rule (Marius): pronunciation ships only with automatic scoring. Otherwise #22 leaves the MVP.
- Stack context: ADR 0001 and 0004 in #33 (React SPA, Capacitor on iOS, AI behind ports, on-device or cloud adapters per feature).

## Verdict: not proven

The evidence shows neither a go nor a no-go:

- Every test so far uses synthetic voices on a laptop. None uses learner speech, which is the case that decides it.
- Nothing tested rules scoring out.
- One approach looks strong: **forced-candidate scoring**. It scores only the expected syllables, trying every tone, using a speech model's frame posteriors instead of a free transcript.
- Several vendor APIs return per-syllable tone scores.

**#22 is deferred from the MVP** (see the decision above). The settling test below takes about a day of work plus an hour of a tutor's time. Its go criteria decide when #22 comes back.

## Leading approach: forced-candidate scoring

The learner is asked to say known syllables, so the scorer does not need to guess *what* was said, only *how*. For each candidate tone sequence over the expected syllables (5ⁿ candidates, or 25 for a two-syllable word), it computes the CTC probability from SenseVoiceSmall's posteriors. The probabilities of all characters sharing a toned syllable are summed per frame. The best-scoring sequence is the tones heard, and the margin over the expected sequence gives a confidence. Free decoding has no language model pulling it toward likely words.

Results, using the original SenseVoiceSmall (int8, 228 MB) on an M4 CPU ([`gop.py`](../../spikes/pronunciation-scoring/gop.py)):

| Voice | Word tones exactly right | Minimal-pair tone errors caught | Isolated syllable tone right |
| --- | --- | --- | --- |
| Meijia (natural, Taiwan) | 19/20 | 14/14 | 33/56 |
| Tingting (natural, mainland) | 18/20 | 13/14 | 36/56 |
| 8 robotic voices | 113/160 | 88/112 | 209/448 |

- About 29 ms per word, including the encoder, for 25 candidates in plain numpy.
- It maps directly onto ADR 0004's `SpeechRecognizer` port: PCM plus expected syllables in, a per-syllable result with confidence out.
- Isolated syllables are weak for every method tried, recognisers included (54–59% of Meijia's tones). Either the TTS does not produce the intended tone on a lone character, or context-free syllables are just hard. Nobody has listened to the clips to check, so the labels are unverified.

## Other evidence

The data is the 9 zh_TW voices built into macOS, plus Tingting (zh_CN) as a control: 14 syllables × 4 tones and 20 words (tone minimal pairs, sandhi, neutral tone), 760 clips. Scripts and raw results are in [`spikes/pronunciation-scoring/`](../../spikes/pronunciation-scoring/README.md).

### Tones from F0 alone

The setup: YIN pitch tracking, semitones against a 4-syllable calibration (*mā má mǎ mà*), a small classifier, and Wilson 95% intervals ([`tones.py`](../../spikes/pronunciation-scoring/tones.py), [`tones_transfer.py`](../../spikes/pronunciation-scoring/tones_transfer.py)).

| Train → test | Logistic regression | Random forest |
| --- | --- | --- |
| 8 robotic voices → Meijia (TW) | 54% [41–66] | 46% [34–59] |
| 8 robotic voices → Tingting (CN) | 61% [48–72] | 55% [42–68] |
| Meijia's own voice, one syllable left out | 75% [62–84] | 91% [81–96] |
| Tingting's own voice, one syllable left out | 91% [81–96] | 91% [81–96] |

- The low cross-voice numbers measure **robotic-to-natural transfer**, not a Taiwan effect. Tingting drops too, and the intervals overlap.
- Within a natural voice, pitch separates the four tones well (91%).
- Training on 8 robotic voices says nothing about learners.

The other measurements, all on the robotic voices:

- Pitch tracking costs about 2–3 ms per clip.
- Accuracy holds at 20 dB SNR (92%) but drops at 10 dB (66%). The RMS voicing gate is the weak point: it also cuts creaky tone 3 endings, so use pYIN or a voicing probability.

Comparing a word's whole contour with the reference clip using DTW ([`words.py`](../../spikes/pronunciation-scoring/words.py)) separated correct from wrong-tone attempts poorly: AUC 0.61–0.75. It has the same robotic-learner mismatch, and sandhi in the robotic voices was never checked.

### Free-decoding speech recognition

[`asr.py`](../../spikes/pronunciation-scoring/asr.py) runs sherpa-onnx int8 models on CPU. The transcript is turned into toned pinyin.

| Model (size) | Meijia words: syllables / tones right | Meijia minimal-pair tone errors caught | Median decode |
| --- | --- | --- | --- |
| SenseVoiceSmall 2024-07-17 (228 MB) | 95% / 85% | 13/13 | 24 ms |
| Paraformer-zh-small (78 MB) | 95% / 90% | 13/13 | 8 ms |
| Whisper tiny (98 MB) | 55% / 45% | 6/8 | 48 ms |
| Whisper base (152 MB) | 65% / 60% | 7/8 | 97 ms |

- On the natural voice, SenseVoice and Paraformer catch every tone error.
- The "snapping to frequent words" seen earlier (老是 → 老师, 預言 → 语言) came from the robotic voices and from a Cantonese fine-tune of SenseVoice that was tested by mistake.
- Whisper hallucinates on short clips (`(字幕:`, "subtitles:") and is not a candidate.
- Free decoding still measures word recognition, not tone perception. Forced-candidate scoring is the cleaner design.

### Parakeet

A Mandarin Parakeet exists, so ADR 0004's question has an answer: NVIDIA `parakeet-ctc-riva-0-6b-unified-zh-cn` on NGC. There is also a Core ML conversion, `FluidInference/parakeet-ctc-0.6b-zh-cn-coreml`:

- 550 MB int8
- CTC logits over 7,001 tokens
- 10.5% CER on 100 FLEURS clips
- CC-BY-4.0 on Hugging Face; the NGC licence is unverified

It is mainland-trained and was not measured here. Its CTC output would also fit forced-candidate scoring on iOS.

### Not measured

- Apple SpeechAnalyzer / SpeechTranscriber (iOS 26). According to the review it returns confidence only, no tone.
- WhisperKit.
- transformers.js / onnxruntime-web on WebGPU.
- Any latency on an iPhone or in WASM.

### Cloud APIs

The table comes from vendor docs, as cited in the #34 review. It was not re-checked here, because the browser session was stopped by a microphone prompt.

| API | Tone-level output | Price | Offline |
| --- | --- | --- | --- |
| Azure Pronunciation Assessment | None for zh: syllable scores and prosody are en-US only; zh-TW gets phoneme scores | $1 per audio hour, 5 h/month free | No |
| SpeechSuper | Per character: tone score, tone heard, sandhi flag | $0.004 per word, $20/month minimum | Its SDK claims offline on iOS and Android |
| Tencent SOE | Expected vs detected tone | ¥5 per 1k calls; 10k calls for ¥9.9 | No |
| iFlytek ISE | `tone_score` plus per-phone tone errors | About ¥4.2 per 1k calls; 500 a day free | Unverified |

None documents support for a Taiwan accent. ADR 0004 already allows cloud adapters, through our server or with the learner's key, with "feature off" as the fallback. So a cloud scorer is a legitimate MVP adapter, and the on-device scorer can follow.

## Taiwan Mandarin points to test, not assume

- **Tone shapes**: Taiwan tone 3 is often a low fall, and tone 2 often dips before rising. This spike did *not* show that these shapes hurt scoring. The mainland control behaved the same. Learner and tutor recordings will tell.
- **Fewer neutral tones**: 謝謝 is often *xièxiè* and 東西 *dōngxī*. Scoring must accept the Taiwan reading.
- **Different lexical tones**: for example 星期 *xīngqí* and 垃圾 *lèsè*. Expected pinyin must come from the word's validated reading in the learner's vocabulary or a Taiwan-aware dictionary (CC-CEDICT "Taiwan pr."), not pypinyin. The prototype still uses pypinyin for word labels; none of its words differ between Taiwan and the mainland, apart from 謝謝, which is handled.
- **Common mergers**: zh/ch/sh → z/c/s and -in/-ing. Every candidate model is mainland-trained, so syllable checks need a leniency policy.
- **Sandhi** (3-3 → 2-3, 一, 不): score against surface tones derived from rules.

## Settling test (next step, about a day)

1. **Tutor recordings.** A paid Taiwanese tutor (about an hour) records 60 items: 40 two-syllable words and 20 short sentences covering every tone, sandhi and Taiwan readings. The tutor also records 30 of them with deliberate wrong tones.
2. **Learner recordings.** 2–3 beginners record the same 60 items. Marius is one of them.
3. **Labels.** The tutor marks each learner syllable right or wrong for tone and segments. A second rater labels 100 syllables, to measure human agreement.
4. **Scoring.** Run the forced-candidate scorer (SenseVoiceSmall), plus one cloud API: iFlytek's free tier or Tencent's ¥9.9 pack.

**Go if, on learner syllables:**

- at most 10% false flags on correct syllables (at most 5% on the tutor's own speech)
- at least 80% of teacher-flagged errors caught, with the lower 95% confidence bound at 70% or more
- agreement with the teacher within 5 points of teacher-vs-teacher agreement

That needs at least 100 erroneous and 300 correct syllables.

If either scorer passes, #22 is reopened, with that scorer behind the `SpeechRecognizer` port. If neither does, #22 stays deferred.

## What the stack needs (#33)

- **Capture**: the `Recorder` port as planned. On iOS, a Capacitor Swift plugin that owns `AVAudioSession`; on the web, `getUserMedia` plus an AudioWorklet. 16 kHz mono PCM.
- **Forced scorer**: raw ONNX posteriors, not a recogniser's transcript. That means running the model directly:
  - in the WebView: onnxruntime-web on WebGPU, falling back to WASM
  - on iOS: onnxruntime or the Core ML Parakeet, through a Swift plugin

  The scorer itself (80-dim fbank, LFR, CTC over 25 candidates) is about 80 lines of portable TypeScript. The SenseVoiceSmall int8 model is 228 MB, downloaded on demand. Its FunASR licence requires attribution and has a non-disparagement clause.
- **Pitch** (optional, for a contour display or as a second signal): YIN in TypeScript, shared by web and iOS.
- **Reference data**: Taiwan-reading pinyin with surface tones after sandhi, plus the cached zh-TW reference clip for playback.
- **Cost**: zero per attempt on-device. In the cloud, about $0.0006–0.004 per attempt.

## Changes after review

- Verdict changed from "no-go" to "not proven".
- The 54% F0 result was transfer, not Taiwan: Tingting was added as a control.
- The SenseVoice tested at first was the WSYue Cantonese fine-tune. Replaced with the original 2024-07-17 model.
- Forced-candidate scoring was added.
- Parakeet: a Mandarin model does exist.
- The cloud section was updated, and the conflict with ADR 0004 removed.
- The self-set 90/10 bar was replaced by criteria tied to teacher agreement.
- The syllable labels in `asr.py` now use the intended tone instead of pypinyin.
