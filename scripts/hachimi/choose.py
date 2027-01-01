import argparse
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

from parts import sounds
from planning import read, save


def beats(text):
    return len(re.findall(r".[ゃゅょぁぃぅぇぉ]?", text))


def entries(folder, name):
    p = Path("ears", folder, name + ".jsonl")
    if p.exists():
        with p.open(encoding="utf8") as f:
            for line in f:
                yield json.loads(line)


def folders():
    return sorted(
        p.parent.name
        for p in Path("ears").glob("*/scores.jsonl")
        if p.parent.name not in ("control", "opener")
    )


def rank(text, name, s, stats, identity=None):
    base, _, _, duration, *_ = s
    t, lo, hi, peak, rms = stats
    n = beats(text)
    match = max(0, base - duration) * min(3.0, max(1, math.sqrt(n / 5)))
    quality = match + duration
    if not t or not peak or not rms:
        return None
    if lo < 10 or t - hi < 15:
        quality += 6
    if rms < 0.035:
        quality += (0.035 - rms) * 36
    if peak / rms > 11:
        quality += 0.05 * (peak / rms - 11)
    if identity is not None:
        floor = 0.955 if n < 3 else 0.969 if n < 7 else 0.976
        quality += max(0, floor - identity) * 8
    # Among equally good readings, prefer an unhurried take with an even level.
    ideal = n * 124 + min(110, 85 + n * 4)
    ratio = (hi - lo) / ideal
    tie = abs(math.log(max(0.05, ratio))) * 0.14 + abs(math.log(0.1 / rms)) * 0.036
    tie += 1.3 * (1 - (identity or 0.96))
    return (round(quality + tie, 6), name, round(quality, 5), s, stats, identity)


def select(rows, takes):
    candidates = defaultdict(list)
    for name in takes:
        speech = {k: stats for k, _, _, stats in entries(name, "reads")}
        references = {k: sum(values) / len(values) for k, *values in entries(name, "voice")}
        scores = {k: (text, s) for k, text, s in entries(name, "scores") if k in rows}
        for k, (text, s) in scores.items():
            v = rows[k]
            if v["target"] != text:
                continue
            item = rank(text, name, s, speech[k], references.get(k))
            if item is not None:
                candidates[k].append(item)
    results = {k: min(v) for k, v in candidates.items()}
    return results, candidates


def tally(rows, best):
    print(
        "chosen",
        len(best),
        "missing",
        len(rows) - len(best),
        "by session",
        Counter(v[1] for v in best.values()).most_common(18),
    )
    for label, group in [
        ("single", lambda v: beats(v["target"]) == 1),
        ("course", lambda v: v["core"] and beats(v["target"]) >= 2),
        ("stories", lambda v: v["book"]),
        ("directory", lambda v: not v["core"] and not v["book"]),
    ]:
        samples = [(k, s[2]) for k, s in best.items() if group(rows[k])]
        if not samples:
            continue
        print(
            label,
            len(samples),
            "above .2/.5/1/2/4/7:",
            *[sum(s > z for _, s in samples) for z in [0.2, 0.5, 1, 2, 4, 7]],
        )
        print(
            " ".join(
                rows[k]["target"][:14] + ":" + str(round(s, 1))
                for k, s in sorted(samples, key=lambda t: -t[1])[:6]
            )
        )


def retake(rows, best, threshold, mode, prefix):
    groups = {"short": {}, "phrase": {}, "scene": {}, "story": {}}
    emphasis = (
        json.loads(Path(__file__).with_name("emphasis.json").read_bytes()) if mode == "emphasis" else {}
    )
    approved = set()
    for name in ("approved-kana", "approved"):
        if Path(name + ".json").is_file():
            approved.update(read(name))
    for k, v in rows.items():
        if k in approved:
            continue
        score = best[k][2] if k in best else math.inf
        n = beats(v["target"])
        if score < threshold * (0.52 if v["core"] or v["book"] else 1):
            continue
        label = mode
        if mode == "alt":
            label = "kata" if n < 4 else "print" if n < 13 else "hira"
        if mode == "guide":
            label = (
                "print"
                if (v["core"] or v["book"] or n > 12) and re.search(r"[一-龠]", v["speak"])
                else "kata"
            )
        text = sounds(v, label).replace("〜", "").replace("～", "")
        if mode == "quotes":
            text = "「" + text.strip("。？！") + "」。"
        if mode == "emphasis":
            text = emphasis.get(v["target"], text.replace("は", "ハ").replace("へ", "ヘ"))
        size = max(len(v["target"]), len(text) - 1)
        group = "short" if size <= 13 else "phrase" if size <= 22 else "scene" if size <= 40 else "story"
        groups[group][k] = text
    for title, group in groups.items():
        print(title, len(group))
        save(prefix + "-" + title, group)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--takes", nargs="+")
    p.add_argument("--retake")
    p.add_argument("--threshold", type=float, default=0.28)
    p.add_argument(
        "--mode", choices=["hira", "kata", "print", "alt", "quotes", "guide", "emphasis"], default="alt"
    )
    a = p.parse_args()
    rows = read("targets")
    best, _ = select(rows, a.takes or folders())
    save("chosen", best)
    tally(rows, best)
    if a.retake:
        retake(rows, best, a.threshold, a.mode, a.retake)
