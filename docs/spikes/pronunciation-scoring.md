# Spike: pronunciation scoring (#21)

- Date: 2026-12-11
- Question: can Taiwan Mandarin pronunciation be scored per syllable and per tone, reliably, at a reasonable cost?
- Rule (Marius): pronunciation ships only with automatic scoring. Otherwise #22 leaves the MVP.
- Stack context: ADR 0001 and 0004 in #33 (React SPA, Capacitor on iOS, AI behind ports).

## Verdict: no-go for the MVP

Drop #22 from the MVP. No option reaches a usable bar for **per-tone** feedback:

- On-device, tones from pitch alone are reliable only on stylised synthetic voices. On the one natural Taiwan voice, accuracy falls to 54%.
- Speech recognition checks syllables reasonably well on words, but its language model "corrects" tone errors into likely words. It cannot judge tones.
- The only cloud API verified to support zh-TW (Azure) scores phonemes but has no tone score.

Syllable checking alone would be feasible on-device. But #22 promises a score per tone, and tones are the hard part of Mandarin for a beginner, so a syllable-only score would mislead learners.

The bar used here: a per-syllable tone verdict that agrees with a teacher on at least 90% of syllables, while flagging at most 10% of correct attempts.

## What was tested

There are no learner recordings yet, so the prototype ([`spikes/pronunciation-scoring/`](../../spikes/pronunciation-scoring/README.md)) uses the 9 zh_TW voices built into macOS as speakers:

- **Meijia**: natural-sounding, the closest to a real Taiwan speaker.
- **8 "Eloquence" voices**: robotic rule-based synthesis, with textbook tone shapes.

The data: 14 syllables × 4 tones, plus 20 words (tone minimal pairs, sandhi and neutral-tone words), for 684 clips. All numbers are on a MacBook (M4) CPU.

### 1. Tones from F0, isolated syllables

YIN pitch tracking, normalised in semitones against the speaker's median pitch. The median comes from a 4-syllable calibration, *mā má mǎ mà*. A small classifier is then tested on a voice it was never trained on (leave-one-speaker-out).

| Condition | Accuracy (4 tones, 504 clips) |
| --- | --- |
| All 9 voices, clean | 91% |
| The 8 robotic voices | 89–100% each |
| **Meijia (natural voice)** | **54%** |
| Meijia, trained on Meijia's other syllables | 75% (tone 4 heard as tone 3 half the time) |
| Noise at 20 dB SNR | 92% |
| Noise at 10 dB SNR | 66% |
| Voice lowered by 5 semitones | 81% |

Pitch tracking costs about 2–3 ms per clip, so it is not the bottleneck. The problem is that **Taiwan tones do not look like the textbook**. Meijia's average contours, in semitones:

- tone 2 dips before it rises (−1.2 → −5.1 → −1.9)
- tone 3 is a plain fall with no final rise (+0.6 → −8.3)
- tone 3 and tone 4 are therefore both falls, differing mainly in timing (+1.8 → −8.2 for tone 4)

The literature points the same way. For native speakers, a trained deep model reaches 97.9% on read speech but only 74.8% on conversational speech ([ToneMamba, arXiv 2611.31267](https://arxiv.org/abs/2611.31267)). Mandarin mispronunciation detection for learners is limited by scarce learner data ([Pitch-aware RNN-T, arXiv 2406.04595](https://arxiv.org/abs/2406.04595)).

### 2. Words scored against a reference contour

The idea: compare the learner's contour with the cached zh-TW reference clip using DTW. The reference already contains tone sandhi and neutral tones, so no rules are needed. Meijia played the reference and the 8 other voices played learners. The test had 160 correct attempts and 150 wrong ones: minimal pairs such as 老師/老是 and 實踐/時間, plus words said without sandhi, such as 水餃 as 3-3.

| Normalisation | AUC | Wrong attempts rejected while accepting 90% of correct ones |
| --- | --- | --- |
| Speaker median | 0.61 | 12% |
| Utterance mean | 0.66 | 21% |
| Shape only (z-score) | 0.75 | 45% |

Even the best variant misses half the tone errors. Words said without sandhi (你好, 一天) often came out *closer* to the reference than the correct reading.

### 3. Speech recognition as a syllable checker

The recognisers are sherpa-onnx int8 models on CPU. The transcript is converted to toned pinyin, so homophone characters do not count as errors.

| Model (download size) | Words: syllables right (Meijia / robotic) | Words: tones right (Meijia / robotic) | Single syllables right (Meijia) | Median decode |
| --- | --- | --- | --- | --- |
| Paraformer-zh-small (78 MB) | 95% / 66% | 90% / 49% | 88% | 20 ms |
| SenseVoice-Small (226 MB) | 90% / 64% | 75% / 51% | 86% | 43 ms |
| Whisper tiny (98 MB) | 55% / 34% | 45% / 24% | 38% | 100 ms |
| Whisper base (152 MB) | 65% / 28% | 60% / 19% | 29% | 175 ms |

- Paraformer and SenseVoice are good enough to check the syllables of a word said by a natural voice.
- Whisper is not good enough. It also hallucinates on short clips, for example returning `(字幕:` ("subtitles:").
- Recognisers snap to frequent words: 老是 came out as 老师, 預言 as 语言, 賣麥 as 买卖. A learner who says the wrong tone, or slightly wrong syllables, gets "corrected" into a real word. Real per-syllable scoring needs forced alignment against the expected syllables, using the model's frame posteriors (a goodness-of-pronunciation score), not the transcript. The high-level recogniser APIs return only text and timestamps. Building that means running the ONNX model directly and validating it on learner speech, which is research, not MVP work.

### Parakeet (the question in ADR 0004)

**There is no Mandarin Parakeet model.** On Hugging Face (checked through the API on 2026-12-11):

- NVIDIA's Parakeet models cover English, 25 European languages (`parakeet-tdt-0.6b-v3`), Japanese, Vietnamese and Danish.
- `canary-1b-v2` covers the same 25 European languages.
- NVIDIA's only Mandarin models are older NeMo Citrinet and Conformer models, not Parakeet.

For Mandarin on-device, the candidates are Paraformer and SenseVoice through sherpa-onnx.

### Cloud

| | Azure Pronunciation Assessment | SpeechSuper | Tencent SOE / iFlytek ISE |
| --- | --- | --- | --- |
| zh-TW | Yes, among 33 locales | Mandarin yes; zh-TW unverified | Unverified, mainland standard |
| Tone score | **No.** Phoneme scores only; phoneme names, syllable scores and prosody are not given for zh-TW | Unverified | Unverified |
| Cost per 3 s attempt | About $0.0008 (real-time STT at $1/h); 5 free hours/month (about 6,000 attempts) | $0.004 per word request on the default pricing tab, $20/month minimum; Mandarin price unverified | Unverified |
| Offline / on iOS | No. The embedded SDK is Limited Access, not on iOS, has no JS SDK, and pronunciation assessment is not documented for it | SDK listed for English and Mandarin; offline unverified | Unverified |

Any cloud option also breaks two product principles: local-first, because it needs the network, and all-in-one mode, because it needs a server or the learner's own key.

## Taiwan Mandarin specifics that any future attempt must handle

- **Tone shapes**: tone 3 is low-falling, not dipping, and tone 2 often dips first, as measured above. Classifiers trained on mainland or textbook shapes misjudge correct Taiwan speech.
- **Fewer neutral tones**: 謝謝 is often *xièxiè* and 東西 *dōngxī*. Scoring must accept the Taiwan reading.
- **Different lexical tones**: for example 星期 *xīngqí* and 垃圾 *lèsè*. Expected pinyin must come from the learner's validated lesson or a Taiwan-aware dictionary (CC-CEDICT "Taiwan pr." tags), never from a mainland-default converter such as pypinyin.
- **Common mergers** in Taiwan speech: zh/ch/sh → z/c/s, and -in/-ing, -en/-eng. A syllable checker trained on mainland data (AISHELL, WenetSpeech) needs a leniency policy here.
- **Sandhi** (3-3 → 2-3, 一, 不): scoring against a reference clip covers it only if the comparison is good enough, and experiment 2 says it is not yet.

## Impact on the stack (#33)

For the MVP, apply ADR 0004's own "Reopen if #21 returns a no-go":

- Remove the pronunciation row from the placement table.
- Remove the `SpeechRecognizer` and `PitchTracker` ports, unless another feature needs them. The tones exercise only plays audio.
- Nothing else in the MVP records audio, so the `Recorder` Capacitor plugin can wait too.

If pronunciation is reopened, the architecture already fits, and the scoring needs:

- **Capture**: the `Recorder` port as planned (Capacitor Swift plugin owning `AVAudioSession`; `getUserMedia` plus an AudioWorklet on the web), 16 kHz mono PCM.
- **Pitch**: YIN in TypeScript, shared by web and iOS, with energy-based voicing, octave-jump repair and median smoothing. The prototype needed all three.
- **Recogniser**: sherpa-onnx (Apache-2.0) has Swift and WebAssembly builds. The same Paraformer model (78 MB, downloaded on demand) can run in a Swift plugin or in the WebView. Decoding takes about 20 ms per word on an M4 CPU. iPhone and WASM will be slower but should stay well under a second (an estimate, not measured).
  - SenseVoice's FunASR licence is permissive but requires attribution and has an unusual non-disparagement clause.
  - Per-syllable scoring needs raw ONNX posteriors (onnxruntime-web / onnxruntime-objc), not just the transcript.
- **Reference data**: reference clips with syllable timings (the cloud TTS returns word boundaries), plus Taiwan-reading pinyin with surface tones after sandhi.
- **Cost**: zero per attempt on-device, against about $0.001–0.004 per attempt in the cloud.

## What would flip this to a go

1. **A real test set**: about 30 minutes of Taiwan speakers plus learner attempts (Marius's own), with a teacher's per-syllable tone labels. Without it, no option can be shown to be reliable, including a vendor's.
2. **A candidate that clears the bar on that set.** In order of cost:
   - a cloud API with Mandarin tone scores, given Taiwan-reading pinyin (SpeechSuper, Tencent SOE)
   - on-device forced alignment with Paraformer or SenseVoice posteriors, plus a tone classifier trained on Taiwan speech instead of textbook shapes

A "record yourself and compare by ear" exercise is cheap and would work today, but it has no score. Marius's rule excludes it, so it stays out unless the rule changes.

## Limits of this spike

- The speakers are synthetic, and only one of them sounds natural. There is no learner speech, which is the case that matters most.
- Latency was measured on a Mac CPU, not on an iPhone or in WASM.
- The vendor facts for SpeechSuper, Tencent and iFlytek could not be checked: the browser session stopped on a microphone prompt. They are marked unverified above. Azure facts come from Microsoft Learn (language support page updated 2026-12-01; how-to page 2025-11-21; embedded speech 2026-07-23) and the Azure pricing page, viewed 2026-12-11.
