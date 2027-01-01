import json
import re
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np

sys.path.insert(0, str(next(Path("hira-tool").glob("*hiragana-asr*")).resolve() / "src/asr"))
from kana_vocab import KanaVocab
from phoneme_vocab import PhonemeVocab


def log(folder, base="ears"):
    return {
        k: [a, b, c]
        for k, a, b, c in map(json.loads, Path(base, folder, "reads.jsonl").read_text("utf8").splitlines())
    }


kv = KanaVocab()
pv = PhonemeVocab()
japanese = {}
for prefix, chars in zip(
    " kstnhm rgzdbp",
    [
        "あいうえお",
        "かきくけこ",
        "さしすせそ",
        "たちつてと",
        "なにぬねの",
        "はひふへほ",
        "まみむめも",
        "や・ゆ・よ",
        "らりるれろ",
        "がぎぐげご",
        "ざじずぜぞ",
        "だぢづでど",
        "ばびぶべぼ",
        "ぱぴぷぺぽ",
    ],
):
    for char, v in zip(chars, "aiueo"):
        if char == "・":
            continue
        c = {
            "や": "y",
            "ゆ": "y",
            "よ": "y",
            "ち": "ch",
            "し": "sh",
            "つ": "ts",
            "ふ": "f",
            "じ": "j",
            "ぢ": "j",
            "づ": "z",
        }.get(char, prefix.strip())
        japanese[char] = (c, v)
japanese.update({"わ": ("w", "a"), "を": ("", "o"), "ん": ("", "N"), "っ": ("", "cl")})
for char, (c, v) in list(japanese.items()):
    if c and v == "i":
        for suffix, new in zip("ゃゅょ", "auo"):
            japanese[char + suffix] = (c if c in ("sh", "ch", "j") else c + "y", new)
for char, phone in zip("うつしちじふでてと", "w ts sh ch j f d t t".split()):
    for suffix, v in zip("ぁぃぅぇぉ", "aiueo"):
        japanese[char + suffix] = (phone, v)

japanese.update({"ゔ": ("v", "u"), "ゎ": ("w", "a"), "ぁ": ("", "a"), "ゃ": ("y", "a")})
for a, (c, _) in list(japanese.items()):
    if len(a) != 1 or a in "っん":
        continue
    for b, v in zip("ぁぃぅぇぉゃゅょ", "aiueoauo"):
        glide = c
        if a == "い" and b == "ぇ":
            glide = "y"
        elif b in "ゃゅょ" and c in ("k", "g", "n", "m", "r", "h", "p", "b", "d", "t"):
            glide += "y"
        japanese.setdefault(a + b, (glide, v))


def mora(text):
    return re.findall(r".[ゃゅょぁぃぅぇぉ]?", text)


def units(text):
    previous = ""
    for m in mora(text):
        if m == "ー":
            c, v = "", previous
        else:
            c, v = japanese[m]
        long = (
            not c
            and previous in ("a", "i", "u", "e", "o")
            and (v == previous or (previous, v) in [("o", "u"), ("e", "i")])
        )
        yield m, c, v, previous if long else ""
        previous = v if not long else previous


@lru_cache(65000)
def targets(text):
    k, p = [], []
    for m, c, v, long in units(text):
        chars = list(m.replace("ゔ", "ぶ"))
        if m in ("ぢ", "づ", "を", "お", "じ", "ず", "ぢゃ", "じゃ"):
            chars[0] = {"ぢ": "ぢじ", "づ": "づず", "じ": "じぢ", "ず": "ずづ", "を": "をお", "お": "おを"}[
                m[0]
            ]
        if long:
            chars[0] += "ー" + "あいうえお"["aiueo".index(long)]
            if long == "o":
                chars[0] += "う"
            if long == "e":
                chars[0] += "い"
        for alt in chars:
            k.append(tuple(sorted(set(kv.stoi[x] for x in alt))))
        if c:
            p.append((pv.stoi["v"], pv.stoi["b"]) if c == "v" else (pv.stoi[c],))
        opts = [v]
        if long:
            opts.append(long)
            if long == "e":
                opts.append("i")
            if long == "o":
                opts.append("u")
        p.append(
            tuple(sorted({pv.stoi[x] for vowel in opts for x in [vowel, vowel.upper()] if x in pv.stoi}))
        )
    return k, p


def match(a, tr, bias, positions=False):
    # Viterbi CTC; give alternative spellings (devoicing, long vowels) a shared state.
    n = len(tr)
    if len(a) < n or not n:
        return (40, 40, 0, [])
    a = np.array(a, dtype=np.float32)
    a[:, 0] -= bias
    raw = a.max(1)
    scores = a[:, [t[0] for t in tr]]
    for j, t in enumerate(tr):
        if len(t) > 1:
            scores[:, j] = a[:, t].max(1)
    states = np.empty((len(a), 2 * n + 1), np.float32)
    states[:, ::2] = a[:, 0:1]
    states[:, 1::2] = scores
    states -= raw[:, None]
    penalty = np.full(2 * n + 1, -1e5, dtype="f")
    penalty[3::2] = [0 if x != y else -1e5 for x, y in zip(tr, tr[1:])]
    prev = np.full(2 * n + 3, -1e5, dtype="f")
    prev[2] = 0
    if positions:
        back = np.empty_like(states, dtype=np.int8)
    for i, row in enumerate(states):
        stay = prev[2:]
        next1 = prev[1:-1]
        next2 = prev[:-2] + penalty
        best = np.maximum(stay, np.maximum(next1, next2))
        if positions:
            back[i] = np.where(stay == best, 0, np.where(next1 == best, 1, 2))
        stay[:] = row + best
    j = 2 * n if prev[-1] > prev[-2] else 2 * n - 1
    loss = -float(prev[j + 2])
    local = np.maximum(0, -(scores - raw[:, None]).max(0))
    result = []
    if positions:
        ix = [[] for t in tr]
        for i in reversed(range(len(a))):
            if j % 2:
                ix[j // 2].append(i)
            j -= int(back[i, j])
        result = [
            max(item, key=lambda x: scores[x, z] - a[x, 0]) if item else -1 for z, item in enumerate(ix)
        ]
    return (loss / n, float(local.max()), int((local > 3).sum()), result)


def metrics(clip, text, stats):
    k, p = targets(text)
    ka = match(clip["k"], k, 1.25)
    ph = match(clip["p"], p, 1.55)
    m = len(mora(text))
    t, lo, hi, peak, rms = stats
    length = hi - lo
    ideal = m * 129 + 140
    ratio = length / ideal
    duration = 5 * max(0, 0.68 - ratio, ratio - 1.36) ** 1.4
    if m < 3:
        duration += 3 * max(0, 0.71 - ratio, ratio - 1.38)
    if m >= 4 and length < m * 72:
        duration += 3
    if not t or not peak:
        duration += 35
    if lo < 30 or t - hi < 40:
        duration += 1.8
    if lo < 10 or t - hi < 15:
        duration += 1.8
    score = 0.65 * ka[0] + 0.46 * ph[0] + 0.054 * ka[1] + 0.04 * ph[1] + duration
    return [
        round(score, 4),
        round(ka[0], 3),
        round(ph[0], 3),
        round(duration, 3),
        round(ka[1], 2),
        round(ph[1], 2),
        ka[2],
        ph[2],
    ]


def score_dir(directory, rows, base="ears"):
    out = Path(base, directory, "scores.jsonl")
    known = (
        {k: (text, s) for k, text, s in map(json.loads, out.read_text("utf8").splitlines())}
        if out.exists()
        else {}
    )
    data = log(directory, base)
    with out.open("a", encoding="utf-8", newline="\n") as f:
        for k, (_, _, stats) in data.items():
            if k not in rows:
                continue
            text = rows[k]["target"]
            if k in known and known[k][0] == text:
                continue
            with np.load(Path(base, directory, k + ".npz")) as clip:
                result = metrics(clip, text, stats)
            print(json.dumps([k, text, result], ensure_ascii=False), file=f)
            known[k] = (text, result)
    return {k: v[1] for k, v in known.items() if k in rows}


def examine(names, rows, group=None):
    scores = {}
    for f in names:
        scores[f] = score_dir(f, rows)
    common = set.intersection(*(set(d) for d in scores.values()))
    if group:
        common &= set(group)
    print("overlap", len(common))
    for name, values in [*scores.items(), ("best", {k: min(d[k] for d in scores.values()) for k in common})]:
        d = log(name) if name != "best" else {}
        data = np.array([values[k] for k in common])
        if not data.size:
            continue
        print(
            name,
            round(float(np.mean(data[:, 0])), 2),
            np.round(np.percentile(data[:, 0], [25, 50, 75, 90, 99]), 2),
            (data[:, 0] < 0.65).sum(),
            (data[:, 0] > 2).sum(),
            (data[:, 0] > 4).sum(),
            sum(1 for k in common if k in d and rows[k]["target"] == d[k][0]),
        )
    return scores


if __name__ == "__main__":
    rows = json.loads(Path("targets.json").read_bytes())
    for k, row in rows.items():
        targets(row["target"])
    examine(sys.argv[1:], rows)
