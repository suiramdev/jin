"""Experiment 2: score whole words against a reference recording with DTW on the F0 contour.

The reference is the Meijia voice (stands in for the app's cached zh-TW TTS clip).
Learners are the other 8 voices. "Correct" = learner says the target word.
"Wrong" = learner says the minimal-pair partner (same syllables, other tones), or the
word with no tone sandhi (isolated syllables spliced together: 3-3 for 水餃, yī tiān...).
Comparing to a reference sidesteps sandhi and neutral-tone rules: the reference already has them.
"""
import json, os, subprocess, pathlib, numpy as np, librosa, soundfile as sf
from f0 import load, f0, semitones, utterance_contour, SR
from gen import VOICES

meta = json.load(open("data/meta.json"))
words = [m for m in meta if m["kind"] == "word"]
syls = [m for m in meta if m["kind"] == "syl"]

# unsandhied versions: isolated citation syllables joined by 60 ms of silence
UNSANDHI = {"水餃": "水餃", "你好": "你好", "一天": "一天", "一個": "一個", "不是": "不是"}

def spliced(voice_idx, text):
    p = pathlib.Path(f"data/splice_v{voice_idx}_{text}.wav")
    if not p.exists():
        parts = []
        for i, ch in enumerate(text):
            q = pathlib.Path(f"data/iso_v{voice_idx}_{ch}.wav")
            if not q.exists():
                try:  # some voices hang after writing the file
                    subprocess.run(["say", "-v", VOICES[voice_idx], "-o", str(q), "--data-format=LEI16@16000", ch], timeout=20)
                except subprocess.TimeoutExpired:
                    pass
            y = load(str(q)) if q.exists() else np.zeros(1, "float32")
            idx = np.where(np.abs(y) > 0.01)[0]
            if len(idx) == 0: return None  # the voice produced silence
            parts += [y[idx[0]:idx[-1]], np.zeros(int(0.06 * SR), "float32")]
        sf.write(p, np.concatenate(parts), SR)
    return str(p)

def speaker_ref(v):
    vals = np.concatenate([f0(load(m["path"])) for m in syls if m["voice"] == v and m["base"] == "ma"])
    return np.nanmedian(vals)

def contour(path, ref):
    c = utterance_contour(f0(load(path)))
    c = semitones(c, ref)[::2]  # 20 ms
    norm = os.environ.get("NORM", "z")  # speaker (AUC 0.61), mean (0.66), z = shape only (0.75)
    if norm == "mean": c = c - c.mean()
    if norm == "z": c = (c - c.mean()) / (c.std() + 1e-6) * 3
    return np.stack([c, np.gradient(c) * 5])

def dist(a, b):
    D, wp = librosa.sequence.dtw(a, b, metric="euclidean", global_constraints=True, band_rad=0.3)
    return D[-1, -1] / len(wp)

def main():
    refs = {v: speaker_ref(v) for v in range(len(VOICES))}
    byv = {(m["voice"], m["text"]): m["path"] for m in words}
    targets = sorted({m["text"] for m in words})
    groups = {}
    for m in words: groups.setdefault(m["group"], set()).add(m["text"])
    rows = []
    for t in targets:
        ref = contour(byv[(0, t)], refs[0])
        partners = [p for p in groups[[m["group"] for m in words if m["text"] == t][0]] if p != t]
        for v in range(1, len(VOICES)):
            rows.append(dict(target=t, kind="correct", voice=v, d=dist(ref, contour(byv[(v, t)], refs[v]))))
            for p in partners:
                rows.append(dict(target=t, kind=f"wrong tones ({p})", voice=v, d=dist(ref, contour(byv[(v, p)], refs[v]))))
            if t in UNSANDHI and spliced(v, t):
                rows.append(dict(target=t, kind="no sandhi", voice=v, d=dist(ref, contour(spliced(v, t), refs[v]))))
    ok = np.array([r["d"] for r in rows if r["kind"] == "correct"])
    bad = np.array([r["d"] for r in rows if r["kind"] != "correct"])
    auc = float(np.mean([[o < b for b in bad] for o in ok]))
    # same-voice comparison: does the correct word beat each wrong variant for that learner?
    wins = []
    for r in rows:
        if r["kind"] == "correct": continue
        c = next(x for x in rows if x["kind"] == "correct" and x["target"] == r["target"] and x["voice"] == r["voice"])
        wins.append(c["d"] < r["d"])
    thr = float(np.percentile(ok, 90))
    summary = dict(n_correct=len(ok), n_wrong=len(bad), auc=round(auc, 3), paired_win_rate=round(float(np.mean(wins)), 3),
                   threshold_at_90pct_accept=round(thr, 2), wrong_rejected_at_that_threshold=round(float(np.mean(bad > thr)), 3),
                   median_correct=round(float(np.median(ok)), 2), median_wrong=round(float(np.median(bad)), 2))
    by_target = {}
    for t in targets:
        rs = [r for r in rows if r["target"] == t]
        by_target[t] = {k: round(float(np.median([r["d"] for r in rs if r["kind"] == k])), 2) for k in dict.fromkeys(r["kind"] for r in rs)}
    print(json.dumps(summary, ensure_ascii=False)); print(json.dumps(by_target, ensure_ascii=False, indent=0))
    json.dump(dict(summary=summary, by_target=by_target), open("results-words.json", "w"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main()
