"""Select the best reading from multiple offline takes, then queue weak entries for another pass."""

import argparse
from collections import Counter, defaultdict
from pathlib import Path

from anchors import katakana
from choose import entries, rank
from lexicon import VOLUMES, in_volume, store
from planning import read
from timbre import penalty, profiles


def prompt(row, mode):
    target = row["target"].replace("ぢ", "じ")
    text = target if mode == "hira" else katakana(target)
    if mode == "context":
        text = f"「{target}」"
    elif mode == "head":
        text = row["head"] if target == row["reading"] and len(row["head"]) <= len(target) else target
    return text + "。"


def selection(items, names, speaker=False):
    chosen = {}
    for name in names:
        if speaker:
            voices = {k: sum(s) / len(s) for k, *s in entries(name, "voice") if k in items}
            pitch = profiles(name, voices)
        for key, heard, phones, stats, target, scores in entries(name, "checks"):
            if key not in items or items[key]["target"] != target:
                continue
            take = rank(target, name, scores, stats)
            if speaker and take:
                similarity = voices[key]
                risk = penalty(target, similarity, pitch[key])
                score, _, quality, *_ = take
                take = (
                    round(score + risk + 3 * (0.97 - similarity), 6),
                    name,
                    round(quality + risk, 5),
                    scores,
                    stats,
                    round(similarity, 6),
                    risk,
                )
            if take and (key not in chosen or take < chosen[key]):
                chosen[key] = take
    return chosen


def report(items, best):
    print("takes", Counter(t[1] for t in best.values()).most_common(), "missing", len(items) - len(best))
    for lo, hi in [(1, 3), (4, 7), (8, 11), (12, 99), (1, 99)]:
        a = [t[2] for k, t in best.items() if lo <= len(items[k]["target"]) <= hi]
        if not a:
            continue
        print(
            f"{lo}-{hi}:",
            len(a),
            ">.28/.5/1/2/4/7:",
            *[sum(x > q for x in a) for q in [0.28, 0.5, 1, 2, 4, 7]],
        )
    print(
        " ".join(
            items[k]["reading"][:20] + ":" + str(round(t[2], 1))
            for k, t in sorted(best.items(), key=lambda p: -p[1][2])[:10]
        )
    )


def prepare(args):
    all_rows = read("reference/items")
    if args.volume == "bench":
        keys = {key for name in args.takes for key, *_ in entries(name, "checks")}
    else:
        keys = {k for k, row in all_rows.items() if in_volume(k, row["reading"]) == args.volume}
    items = {k: all_rows[k] for k in sorted(keys)}
    best = selection(items, args.takes, args.speaker)
    report(items, best)
    folder = Path("reference")
    store(folder, "best-" + args.volume, best)
    if not args.out:
        return
    retakes = defaultdict(dict)
    for k, row in items.items():
        if k in best and best[k][2] < args.threshold:
            continue
        text = prompt(row, args.variant)
        length = len(text) - 1
        group = "short" if length <= 11 else "phrase" if length <= 21 else "long"
        retakes[group][k] = text
    for name in ("short", "phrase", "long"):
        store(folder, args.out + "-" + name, retakes[name])
        print(name, len(retakes[name]))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("volume", choices=(*VOLUMES, "bench"))
    p.add_argument("takes", nargs="+")
    p.add_argument("--out")
    p.add_argument("--speaker", action="store_true")
    p.add_argument("--threshold", type=float, default=0.55)
    p.add_argument("--variant", choices=("hira", "kata", "context", "head"), default="kata")
    prepare(p.parse_args())
