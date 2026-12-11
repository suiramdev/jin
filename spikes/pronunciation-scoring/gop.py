"""Experiment 4: forced-candidate (GOP-style) tone scoring with SenseVoiceSmall CTC posteriors.

No free decoding. Per frame, the probabilities of all character tokens that share a toned
syllable are summed into one class. Each candidate tone sequence over the *expected* syllables
is scored with the CTC forward algorithm; the best-scoring sequence is the tones heard.
Adapted from the PR #34 review.
"""
import json, itertools, time, numpy as np, onnxruntime as ort, kaldi_native_fbank as knf
from pypinyin import pinyin, lazy_pinyin, Style
from scipy.special import logsumexp
from f0 import load

M = "models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17/"  # original SenseVoiceSmall
sess = ort.InferenceSession(M + "model.int8.onnx"); md = sess.get_modelmeta().custom_metadata_map
neg_mean = np.array(md["neg_mean"].split(","), "float32"); inv_std = np.array(md["inv_stddev"].split(","), "float32")
toks = [l.rsplit(" ", 1)[0] for l in open(M + "tokens.txt", encoding="utf8")]
cls = {}  # toned syllable -> token ids
for i, t in enumerate(toks):
    if len(t) == 1 and "一" <= t <= "鿿":
        cls.setdefault(pinyin(t, style=Style.TONE3, neutral_tone_with_five=True)[0][0], []).append(i)

def feats(y):
    o = knf.FbankOptions(); o.frame_opts.dither = 0; o.frame_opts.samp_freq = 16000; o.mel_opts.num_bins = 80
    o.frame_opts.snip_edges = False; o.frame_opts.window_type = "hamming"
    fb = knf.OnlineFbank(o); fb.accept_waveform(16000, (y * 32768).tolist()); fb.input_finished()
    F = np.array([fb.get_frame(i) for i in range(fb.num_frames_ready)], "float32")
    F = np.concatenate([np.repeat(F[:1], 3, 0), F]); T = (len(F) - 7) // 6 + 1  # LFR 7/6
    L = np.stack([F[i * 6:i * 6 + 7].reshape(-1) for i in range(T)])
    return (L + neg_mean) * inv_std

def logp(y):
    x = feats(y)[None]
    lg = sess.run(None, {"x": x, "x_length": np.array([x.shape[1]], "int32"), "language": np.array([3], "int32"),
                         "text_norm": np.array([15], "int32")})[0][0][4:]  # drop the 4 prompt frames
    return lg - logsumexp(lg, axis=1, keepdims=True)

def ctc(lp, seq):
    """log P(seq), blank = 0, labels = toned syllable classes."""
    cols = [lp[:, 0]] + [logsumexp(lp[:, cls[s]], axis=1) if s in cls else np.full(len(lp), -1e9) for s in seq]
    ext = [0]; [ext.extend([k + 1, 0]) for k in range(len(seq))]
    E = np.stack([cols[e] for e in ext], 1); S = E.shape[1]; a = np.full(S, -np.inf); a[0] = E[0, 0]; a[1] = E[0, 1]
    for t in range(1, len(E)):
        b = a.copy(); b[1:] = np.logaddexp(b[1:], a[:-1])
        for s in range(3, S, 2):
            if ext[s] != ext[s - 2]: b[s] = np.logaddexp(b[s], a[s - 2])
        a = b + E[t]
    return np.logaddexp(a[-1], a[-2])

def scores(lp, bases, tones=(1, 2, 3, 4, 5)):
    return {c: ctc(lp, [f"{b}{t}" for b, t in zip(bases, c)]) for c in itertools.product(tones, repeat=len(bases))}

if __name__ == "__main__":
    meta = json.load(open("data/meta.json")) + json.load(open("data_tt/meta.json"))
    names = {0: "Meijia", 9: "Tingting"}
    res, times = {}, []
    for m in meta:
        key = names.get(m["voice"], "robotic"); y = load(m["path"])
        t0 = time.perf_counter(); lp = logp(y)
        if m["kind"] == "syl":
            sc = scores(lp, [m["base"]], (1, 2, 3, 4))
            res.setdefault((key, "syllable tone right"), []).append(max(sc, key=sc.get)[0] == m["tone"])
        else:
            exp = lazy_pinyin(m["text"], style=Style.TONE3, neutral_tone_with_five=True)
            if m["text"] == "謝謝": exp = ["xie4", "xie4"]
            m["et"] = tuple(int(e[-1]) for e in exp); m["sc"] = sc = scores(lp, [e[:-1] for e in exp])
            times.append(time.perf_counter() - t0)
            res.setdefault((key, "word: exact tones"), []).append(max(sc, key=sc.get) == m["et"])
    W = [m for m in meta if m["kind"] == "word"]
    for a in W:  # audio of B scored as an attempt at A: is B's own tone sequence preferred?
        for b in W:
            if a["group"] == b["group"] and a["text"] != b["text"] and a["voice"] == b["voice"] and a["et"] != b["et"] and a["et"] in b["sc"]:
                res.setdefault((names.get(a["voice"], "robotic"), "minimal-pair tone error caught"), []).append(b["sc"][b["et"]] > b["sc"][a["et"]])
    out = {f"{k[0]}: {k[1]}": f"{sum(v)}/{len(v)}" for k, v in sorted(res.items())}
    out["median ms per word (encoder + 25 candidates)"] = round(float(np.median(times)) * 1000, 1)
    for k, v in out.items(): print(f"{k:50s} {v}")
    json.dump(out, open("results-gop.json", "w"), ensure_ascii=False, indent=1)
