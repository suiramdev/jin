"""Same syllables and words with Tingting (natural mainland voice) -> data_tt/. Control for Meijia."""
import json, pathlib
from concurrent.futures import ThreadPoolExecutor
from gen import SYLLABLES, WORDS, say

out = pathlib.Path("data_tt"); out.mkdir(exist_ok=True)
jobs, meta = [], []
for base, chars in SYLLABLES.items():
    for t, ch in enumerate(chars, 1):
        p = out / f"syl_tt_{base}{t}.wav"; jobs.append(("Tingting", ch, p))
        meta.append(dict(kind="syl", voice=9, base=base, tone=t, text=ch, path=str(p)))
for text, tones, group in WORDS:
    p = out / f"word_tt_{text}.wav"; jobs.append(("Tingting", text, p))
    meta.append(dict(kind="word", voice=9, text=text, tones=tones, group=group, path=str(p)))
with ThreadPoolExecutor(8) as ex:
    list(ex.map(lambda j: say(*j), jobs))
json.dump(meta, open(out / "meta.json", "w"), ensure_ascii=False, indent=1)
print(len(meta), "files")
