"""Experiment 1b: is the Meijia drop a Taiwan effect or robotic-to-natural transfer?

Adds Tingting (natural, mainland) as a control and within-speaker tests
(leave one syllable base out). Wilson 95% CIs. Adapted from the PR #34 review.
"""
import json, numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from statsmodels.stats.proportion import proportion_confint
from f0 import load, f0, nucleus, semitones
from tones import features

meta = [m for f in ("data/meta.json", "data_tt/meta.json") for m in json.load(open(f)) if m["kind"] == "syl"]
C = {m["path"]: nucleus(f0(load(m["path"]))) for m in meta}
V = sorted({m["voice"] for m in meta})
med = {v: np.nanmedian(np.concatenate([C[m["path"]] for m in meta if m["voice"] == v and m["base"] == "ma"])) for v in V}
X = np.array([features(semitones(C[m["path"]], med[m["voice"]])) for m in meta])
y = np.array([m["tone"] for m in meta]); g = np.array([m["voice"] for m in meta]); b = np.array([m["base"] for m in meta])
ROBOT = list(range(1, 9))

def fmt(k, n):
    lo, hi = proportion_confint(k, n, method="wilson"); return f"{k}/{n} = {k/n:.0%} [{lo:.0%}-{hi:.0%}]"

out = {}
for cname, mk in [("logreg", lambda: LogisticRegression(max_iter=5000)), ("forest", lambda: RandomForestClassifier(500, random_state=0))]:
    for train, test, label in [(ROBOT, [0], "robotic 8 -> Meijia (TW)"), (ROBOT, [9], "robotic 8 -> Tingting (CN)")]:
        tr, te = np.isin(g, train), np.isin(g, test)
        p = mk().fit(X[tr], y[tr]).predict(X[te]); out[f"{cname}: {label}"] = fmt(int((p == y[te]).sum()), int(te.sum()))
    for v, name in [(0, "Meijia"), (9, "Tingting")]:
        k = 0
        for base in sorted(set(b)):
            tr, te = (g == v) & (b != base), (g == v) & (b == base)
            k += int((mk().fit(X[tr], y[tr]).predict(X[te]) == y[te]).sum())
        out[f"{cname}: {name} own voice, leave one syllable out"] = fmt(k, int((g == v).sum()))
for k, v in out.items(): print(f"{k:55s} {v}")
json.dump(out, open("results-tones-transfer.json", "w"), ensure_ascii=False, indent=1)
