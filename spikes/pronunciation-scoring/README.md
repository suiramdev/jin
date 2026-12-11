# Pronunciation scoring spike (#21)

Throwaway experiments behind [docs/spikes/pronunciation-scoring.md](../../docs/spikes/pronunciation-scoring.md). Not app code.

Needs macOS (test audio comes from the system zh_TW voices) and `uv`.

```sh
uv run python gen.py             # 684 clips: 14 syllables x 4 tones + 20 words, 9 zh_TW voices -> data/
uv run python tones.py           # exp 1: F0 tone classification, leave-one-speaker-out -> results-tones.json
uv run python words.py           # exp 2: word vs reference contour (DTW) -> results-words.json
# exp 3 needs the sherpa-onnx models in models/ (see the report for the release names)
uv run python asr.py && uv run python asr_breakdown.py   # -> results-asr.json
```
