"""Experiment 3: on-device ASR as a syllable checker (sherpa-onnx, CPU, int8).

Transcripts are converted to toned pinyin so homophone characters don't count as errors.
- syllables ok: toneless pinyin of the transcript matches the expected text (segments right)
- tones ok: toned pinyin matches too
- minimal pairs: audio of word B scored as an attempt at word A (same syllables, other
  tones). The ASR "catches" the tone error if its toned pinyin differs from A's.
"""
import json, time, sys, numpy as np, sherpa_onnx
from pypinyin import lazy_pinyin, Style
from f0 import load, SR

M = "models/"
def recognizers():
    return {
        "sensevoice-small int8 (228 MB)": lambda: sherpa_onnx.OfflineRecognizer.from_sense_voice(
            model=M + "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17/model.int8.onnx",
            tokens=M + "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17/tokens.txt", language="zh", use_itn=False, num_threads=4),
        "paraformer-zh-small int8 (78 MB)": lambda: sherpa_onnx.OfflineRecognizer.from_paraformer(
            paraformer=M + "sherpa-onnx-paraformer-zh-small-2024-03-09/model.int8.onnx",
            tokens=M + "sherpa-onnx-paraformer-zh-small-2024-03-09/tokens.txt", num_threads=4),
        "whisper-tiny int8 (98 MB)": lambda: sherpa_onnx.OfflineRecognizer.from_whisper(
            encoder=M + "sherpa-onnx-whisper-tiny/tiny-encoder.int8.onnx", decoder=M + "sherpa-onnx-whisper-tiny/tiny-decoder.int8.onnx",
            tokens=M + "sherpa-onnx-whisper-tiny/tiny-tokens.txt", language="zh", task="transcribe", num_threads=4),
        "whisper-base int8 (152 MB)": lambda: sherpa_onnx.OfflineRecognizer.from_whisper(
            encoder=M + "sherpa-onnx-whisper-base/base-encoder.int8.onnx", decoder=M + "sherpa-onnx-whisper-base/base-decoder.int8.onnx",
            tokens=M + "sherpa-onnx-whisper-base/base-tokens.txt", language="zh", task="transcribe", num_threads=4),
    }

def han(s): return "".join(ch for ch in s if "一" <= ch <= "鿿")
def py(s, tones=True):
    return lazy_pinyin(han(s), style=Style.TONE3 if tones else Style.NORMAL, neutral_tone_with_five=True)

meta = json.load(open("data/meta.json"))
words = [m for m in meta if m["kind"] == "word"]
syls = [m for m in meta if m["kind"] == "syl"]
# expected toned pinyin, Taiwan readings, surface tones not applied (ASR outputs lexical tones)
EXPECT = {m["text"]: py(m["text"]) for m in meta}
EXPECT.update({"謝謝": ["xie4", "xie4"]})
# syllables: the intended tone is known, don't trust pypinyin for it (要, 會... have several readings)
EXPECT_SYL = {m["path"]: [f"{m['base']}{m['tone']}"] for m in syls}
def expect(m): return EXPECT_SYL.get(m["path"], EXPECT[m["text"]])

def main():
    out = {}
    for name, make in recognizers().items():
        rec = make(); hyp = {}; times = []; dur = 0
        for m in syls + words:
            y = load(m["path"]); s = rec.create_stream(); s.accept_waveform(SR, y)
            t0 = time.perf_counter(); rec.decode_stream(s); times.append(time.perf_counter() - t0); dur += len(y) / SR
            hyp[m["path"]] = s.result.text
        def score(items):
            seg = np.mean([py(hyp[m["path"]], False) == [p[:-1] for p in expect(m)] for m in items])
            ton = np.mean([py(hyp[m["path"]]) == expect(m) for m in items])
            return round(float(seg), 3), round(float(ton), 3)
        # minimal pairs among words
        groups = {}
        for m in words: groups.setdefault(m["group"], []).append(m)
        caught = []
        for g in groups.values():
            for a in g:
                for b in g:
                    if a["text"] != b["text"] and a["voice"] == b["voice"] and EXPECT[a["text"]] != EXPECT[b["text"]]:
                        caught.append(py(hyp[b["path"]]) != EXPECT[a["text"]])
        out[name] = dict(
            syllables_segments_ok=score(syls)[0], syllables_tones_ok=score(syls)[1],
            words_segments_ok=score(words)[0], words_tones_ok=score(words)[1],
            minimal_pair_tone_errors_caught=round(float(np.mean(caught)), 3),
            median_decode_ms=round(float(np.median(times)) * 1000, 1), rtf=round(sum(times) / dur, 3),
            hyp=hyp
        )
        print(name, json.dumps({k: v for k, v in out[name].items() if k != "examples"}), flush=True)
    json.dump(out, open("results-asr.json", "w"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main()
