"""Synthesize test audio with the macOS zh_TW voices (a proxy for real speakers)."""
import json, subprocess, pathlib
from concurrent.futures import ThreadPoolExecutor

VOICES = ["Meijia", "Eddy (Chinese (Taiwan))", "Flo (Chinese (Taiwan))", "Grandma (Chinese (Taiwan))",
          "Grandpa (Chinese (Taiwan))", "Reed (Chinese (Taiwan))", "Rocko (Chinese (Taiwan))",
          "Sandy (Chinese (Taiwan))", "Shelley (Chinese (Taiwan))"]

# base syllable -> characters for tones 1..4 (Taiwan readings)
SYLLABLES = {
    "ma": "媽麻馬罵", "yi": "衣姨椅意", "wu": "屋無五霧", "tang": "湯糖躺燙",
    "hui": "灰回毀會", "fu": "夫福斧父", "yao": "腰搖咬要", "ba": "八拔把爸",
    "tong": "通同桶痛", "qi": "七騎起氣", "shi": "詩十使是", "guo": "鍋國果過",
    "xiang": "香詳想向", "da": "搭答打大",
}

# words: text, surface tones (after sandhi, Taiwan reading), minimal-pair group
WORDS = [
    ("老師", "31", "laoshi"), ("老是", "34", "laoshi"),
    ("同意", "24", "tongyi"), ("統一", "31", "tongyi"),
    ("練習", "42", "lianxi"), ("聯繫", "24", "lianxi"),
    ("語言", "32", "yuyan"), ("預言", "42", "yuyan"),
    ("時間", "21", "shijian"), ("實踐", "24", "shijian"),
    ("水餃", "23", "shuijiao"), ("睡覺", "44", "shuijiao"),
    ("你好", "23", "nihao"), ("買賣", "34", "maimai"), ("賣麥", "44", "maimai"),
    ("一天", "41", "yitian"), ("一個", "24", "yige"), ("不是", "24", "bushi"),
    ("媽媽", "15", "mama"), ("謝謝", "44", "xiexie"),
]

def say(voice, text, path):
    if not path.exists():
        try:  # some voices hang after writing the file
            subprocess.run(["say", "-v", voice, "-o", str(path), "--data-format=LEI16@16000", text], timeout=30)
        except subprocess.TimeoutExpired:
            pass

def main():
    out = pathlib.Path("data"); out.mkdir(exist_ok=True)
    jobs, meta = [], []
    for vi, v in enumerate(VOICES):
        for base, chars in SYLLABLES.items():
            for t, ch in enumerate(chars, 1):
                p = out / f"syl_v{vi}_{base}{t}.wav"
                jobs.append((v, ch, p)); meta.append(dict(kind="syl", voice=vi, base=base, tone=t, text=ch, path=str(p)))
        for text, tones, group in WORDS:
            p = out / f"word_v{vi}_{text}.wav"
            jobs.append((v, text, p)); meta.append(dict(kind="word", voice=vi, text=text, tones=tones, group=group, path=str(p)))
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda j: say(*j), jobs))
    json.dump(meta, open(out / "meta.json", "w"), ensure_ascii=False, indent=1)
    print(len(meta), "files")

if __name__ == "__main__":
    main()
