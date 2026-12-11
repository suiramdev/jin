"""Experiment 1: classify the four citation tones of monosyllables from F0 alone.

Leave-one-speaker-out: the classifier never sees the test voice. Speaker range is
normalised with a per-speaker reference F0 taken from a short calibration (the
four tones of "ma"), as the app would do on first use.
"""
import json, time, numpy as np, librosa
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix
from f0 import load, f0, nucleus, semitones, resample, SR

meta = [m for m in json.load(open("data/meta.json")) if m["kind"] == "syl"]

def add_noise(y, snr_db, rng):
    n = rng.standard_normal(len(y)).astype("float32")
    p = np.mean(y ** 2) / (10 ** (snr_db / 10))
    return y + n * np.sqrt(p / np.mean(n ** 2))

def features(c_st):
    r = resample(c_st, 12)
    return np.concatenate([r, np.diff(r), [len(c_st) / 100]])

def run(condition, transform=None):
    rng = np.random.default_rng(0)
    contours, t0 = {}, time.perf_counter()
    for m in meta:
        y = load(m["path"])
        if transform: y = transform(y, rng)
        contours[m["path"]] = nucleus(f0(y))
    per_clip_ms = (time.perf_counter() - t0) / len(meta) * 1000
    voices = sorted({m["voice"] for m in meta})
    # calibration: median F0 of the speaker's four "ma" syllables
    ref = {v: np.nanmedian(np.concatenate([contours[m["path"]] for m in meta if m["voice"] == v and m["base"] == "ma"])) for v in voices}
    X = np.array([features(semitones(contours[m["path"]], ref[m["voice"]])) for m in meta])
    y = np.array([m["tone"] for m in meta]); g = np.array([m["voice"] for m in meta])
    pred = np.zeros_like(y)
    for v in voices:
        tr, te = g != v, g == v
        clf = LogisticRegression(max_iter=2000, C=1.0).fit(X[tr], y[tr])
        pred[te] = clf.predict(X[te])
    acc = (pred == y).mean()
    per_voice = {v: round(float((pred[g == v] == y[g == v]).mean()), 3) for v in voices}
    return dict(condition=condition, n=len(y), accuracy=round(float(acc), 3), per_voice=per_voice,
                confusion=confusion_matrix(y, pred, labels=[1, 2, 3, 4]).tolist(), f0_ms_per_clip=round(per_clip_ms, 1))

if __name__ == "__main__":
    results = [
        run("clean"),
        run("noise 20 dB SNR", lambda y, r: add_noise(y, 20, r)),
        run("noise 10 dB SNR", lambda y, r: add_noise(y, 10, r)),
        run("pitch shifted -5 semitones (lower voice)", lambda y, r: librosa.effects.pitch_shift(y, sr=SR, n_steps=-5)),
    ]
    for r in results: print(json.dumps(r, ensure_ascii=False))
    json.dump(results, open("results-tones.json", "w"), ensure_ascii=False, indent=1)
