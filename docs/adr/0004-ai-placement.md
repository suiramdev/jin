# 0004. AI placement: ports, per-feature policy, and the on-device path

- Status: Proposed
- Date: 2026-12-11
- Issues: #1, #21
- Depends on: 0001, 0003

## Context

Several features use AI: OCR (#8, #9), structuring what OCR extracts into words, sentences and patterns (#8, #9), i+1 sentence generation (#13), TTS (#14), and pronunciation scoring (#21, #22). The product doc asks for each one to run on-device or in the cloud depending on cost and performance. It must also work in all-in-one mode, where no server holds an API key. The pronunciation spike (#21) has reported: scoring is not proven yet, and #22 is deferred from the MVP ([spike report](../spikes/pronunciation-scoring.md) ([#34](https://github.com/suiramdev/jin/pull/34))).

## Decision

### Ports, not providers

`packages/ai` defines one port per capability. The app depends on the ports and never on a provider.

| Port | Input → output |
| --- | --- |
| `TextRecognizer` | image or PDF page → text with layout |
| `Extractor` | recognised text → candidate words, sentences, patterns (always reviewed by the learner, #10) |
| `SentenceGenerator` | known words + grammar + target new word → sentences (checked by `core`, never trusted) |
| `Speaker` | text + voice → audio file |
| `PitchTracker` | PCM → F0 contour |
| `SpeechRecognizer` | PCM + expected syllables → per-syllable result, with a confidence where the model gives one |

Each port can have four kinds of adapter:

1. **Native iOS**: an existing React Native library (`react-native-executorch`, `whisper.rn`, ONNX Runtime) or our own Expo module in Swift (Apple Vision, AVSpeechSynthesizer, Core ML / WhisperKit, sherpa-onnx, Apple's Speech framework). Models run in the app process, and audio never crosses a bridge as JSON.
2. **In the browser** (web build only): WASM, or WebGPU through `onnxruntime-web` / `transformers.js`. WebGPU shipped in Safari 26 and is in current Chrome; every WebGPU path keeps a WASM fallback.
3. **Cloud through our server**: an oRPC procedure. The provider key stays on the server, with per-user limits.
4. **Cloud direct**: the learner's own key, called from the client. Used only in all-in-one mode. On the web, this works only with providers that allow browser calls (CORS). On iOS, React Native's `fetch` is native HTTP and has no CORS. If a provider blocks browser calls, the feature is off in web all-in-one.

A small policy table in the client picks an adapter per feature, from mode (backend or all-in-one), platform and availability. Changing where a feature runs means changing a row, not the feature.

### Starting placement per feature

| Feature | Default | Fallback | Reason |
| --- | --- | --- | --- |
| OCR | iOS: Apple Vision on-device (it recognises `zh-Hant` and `zh-Hans`). Web: a cloud vision model. PDFs with a text layer skip OCR: PDFKit on iOS, pdf.js on the web. | Cloud direct (all-in-one web) or manual entry | Free and offline on iOS. Extraction already needs the cloud. |
| Extraction | Cloud LLM, server or direct | Manual entry | Mixed hanzi, pinyin and French or English notes need a strong model. Every result is reviewed anyway. On-device LLMs (Apple Foundation Models on Apple Intelligence devices) are a later experiment, not a dependency. |
| i+1 generation | Cloud LLM. A batch is generated ahead while online and stored as content, so practice stays offline. | Practice uses words, and sentences kept from imports if any | Quality matters, and the known-word check in `core` filters the output. |
| TTS | Cloud neural zh-TW voice, cached as audio files | Platform voice (AVSpeechSynthesizer zh-TW on iOS, Web Speech where a zh-TW voice exists) | Taiwan Mandarin voice quality. Cached audio keeps playback offline. All-in-one mode uses the platform voice by default. |
| Pronunciation | **Deferred from the MVP.** #22 returns when the settling test in the [spike report](../spikes/pronunciation-scoring.md) ([#34](https://github.com/suiramdev/jin/pull/34)) passes. When it does, on-device (see below). | Feature off | The spike found scoring not proven on learner speech. When it ships, latency, offline use and cost all point to on-device. |

### The on-device path for pronunciation (#21, deferred)

This is the path #22 takes if the settling test passes. The spike's leading approach is **forced-candidate scoring**: CTC posteriors from an on-device model (SenseVoiceSmall in the spike) are scored against every tone sequence for the expected syllables. That fits the `SpeechRecognizer` port as it is.

The parts that still hold:

- **Capture.** Audio comes from a `Recorder` port as mono PCM (16 kHz is the target rate). On iOS it is `react-native-audio-api`'s recorder, so we control `AVAudioSession` and permissions. It has no web recorder, so the web uses the browser's own `getUserMedia` and an AudioWorklet. The two adapters differ; both deliver `Float32Array` frames.
- **Tones.** `PitchTracker` is plain TypeScript over `Float32Array` (a YIN-family tracker, pYIN for voicing per the spike), with no audio API in it. Each platform hosts it: on the JS thread on iOS, in an AudioWorklet or worker on the web. One implementation, at no cost per use. Audio-thread worklets on React Native (`react-native-audio-worklets`, 0.1) are too young to depend on.
- **Syllables.** `SpeechRecognizer` can be backed by any of these. The settling test picks among them:
  - native iOS: WhisperKit (Core ML, now in [argmax-oss-swift](https://github.com/argmaxinc/argmax-oss-swift)), sherpa-onnx (Paraformer, SenseVoice, Whisper models), Apple's Speech framework (`SpeechAnalyzer` on iOS 26, `SFSpeechRecognizer` on-device before that)
  - in React Native: `whisper.rn`, `react-native-executorch`
  - on the web: Whisper through `transformers.js` / `onnxruntime-web` on WebGPU, with WASM as a fallback
  - cloud, as the baseline to beat
- **Confidence per syllable.** Whisper decodes text and gives no reliable per-syllable confidence. CTC or alignment-based models (Paraformer, SenseVoice, or forced alignment over any recogniser) do. The spike points to CTC models with forced-candidate scoring. The port still allows a result without a confidence.
- **Parakeet.** A Mandarin Parakeet exists (`parakeet-ctc-riva-0-6b-unified-zh-cn` on NGC, and a Core ML conversion, `FluidInference/parakeet-ctc-0.6b-zh-cn-coreml`). It is another CTC candidate.
- **Models are downloaded on demand**, not bundled, and cached on the device. The app size stays small, and only learners who use the feature download a model.
- iOS and the web may end up with different recognisers behind the same port. The settling test picks on evidence, and the policy table records the result.

## Consequences

- Each feature can move between on-device and cloud without UI changes, and the cost decision (an open question in the product doc) becomes a policy table, not a refactor.
- Cloud features need a reachable server, or a key the learner brings. All-in-one learners without either still get every exercise, using manual entry, platform TTS and the sentences kept from imports, if any.
- We own a few Expo modules in Swift (Vision first) and their versioning.
- Model downloads need storage management: showing their size, letting the learner delete them, and an offline check before an exercise that needs one.

## Reopen if

- The settling test passes: #22 comes back into scope, and the pronunciation row moves to on-device. If it fails, the pronunciation row and the `SpeechRecognizer` port go.
- Cloud costs, once the business model is decided, push extraction or generation on-device.
- On-device LLMs get good enough at structured extraction in Traditional Chinese.
