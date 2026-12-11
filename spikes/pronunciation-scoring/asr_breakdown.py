"""Per-voice view of results-asr.json: natural voice (Meijia) vs the robotic Eloquence voices."""
import json, numpy as np
from asr import py, EXPECT, words, syls
d = json.load(open("results-asr.json"))
for name, r in d.items():
    h = r["hyp"]
    for label, vs in [("Meijia", {0}), ("other 8", set(range(1, 9)))]:
        sy = [m for m in syls if m["voice"] in vs]; wo = [m for m in words if m["voice"] in vs]
        seg = lambda it: np.mean([py(h[m["path"]], False) == [p[:-1] for p in EXPECT[m["text"]]] for m in it])
        ton = lambda it: np.mean([py(h[m["path"]]) == EXPECT[m["text"]] for m in it])
        # minimal pairs where the ASR got the segments right: did it also report the other tones?
        caught, n = 0, 0
        for a in wo:
            for b in wo:
                if a["group"] == b["group"] and a["text"] != b["text"] and a["voice"] == b["voice"] and EXPECT[a["text"]] != EXPECT[b["text"]]:
                    hb = py(h[b["path"]])
                    if [p[:-1] for p in hb] == [p[:-1] for p in EXPECT[a["text"]]]:
                        n += 1; caught += hb != EXPECT[a["text"]]
        print(f"{name:34s} {label:8s} syl seg {seg(sy):.2f} tone {ton(sy):.2f} | word seg {seg(wo):.2f} tone {ton(wo):.2f} | tone error caught when segments right {caught}/{n}")
