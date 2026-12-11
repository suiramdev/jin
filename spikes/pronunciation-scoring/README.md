# Pronunciation scoring spike (#21)

Throwaway experiments behind [docs/spikes/pronunciation-scoring.md](../../docs/spikes/pronunciation-scoring.md). Not app code.

Needs macOS (test audio comes from the system Chinese voices) and `uv`.

```sh
uv run python gen.py             # 684 clips: 14 syllables x 4 tones + 20 words, 9 zh_TW voices -> data/
uv run python gen_tingting.py    # same items with Tingting (zh_CN), the natural-voice control -> data_tt/
uv run python tones.py           # exp 1: F0 tone classification, leave-one-speaker-out -> results-tones.json
uv run python tones_transfer.py  # exp 1b: robotic->natural transfer vs within-speaker -> results-tones-transfer.json
uv run python words.py           # exp 2: word vs reference contour (DTW) -> results-words.json
uv run python asr.py && uv run python asr_breakdown.py   # exp 3: free-decoding ASR -> results-asr.json
uv run python gop.py             # exp 4: forced-candidate tone scoring -> results-gop.json
```

Models for exp 3 and 4 go in `models/`, from the sherpa-onnx `asr-models` release:
`sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17` (the original SenseVoiceSmall; the 2025-09-09 one is a Cantonese fine-tune),
`sherpa-onnx-paraformer-zh-small-2024-03-09`, `sherpa-onnx-whisper-tiny`, `sherpa-onnx-whisper-base`.

`gop.py` and `tones_transfer.py` are adapted from the review on #34.
