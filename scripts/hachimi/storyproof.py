"""Choose an uncut take for each printed sentence, queue difficult readings, and flag outliers."""

import argparse
from collections import Counter
from pathlib import Path

from choose import entries
from judge import kv, pv, targets
from lexicon import store
from planning import read
from proof import selection


def distance(expected, actual):
    # A sustained vowel may get transcribed as one sound. The phoneme track is a second opinion.
    prev = list(range(len(actual) + 1))
    for i, alternatives in enumerate(expected):
        row = [i + 1]
        for j, value in enumerate(actual):
            row.append(min(prev[j] + int(value not in alternatives), row[-1] + 1, prev[j + 1] + 1))
        prev = row
    return prev[-1]


def risk(target, kana, phones, quality):
    expected_kana, expected_phones = targets(target)
    a = distance(expected_kana, [kv.stoi.get(s) for s in kana])
    b = distance(expected_phones, [pv.stoi.get(s) for s in phones.split()])
    # Penalize agreement on missing and inserted syllables more than a single uncertain decoding.
    return round(quality + .115 * min(a, b) + .025 * max(a, b), 5)


def takes(records, folders):
    best = {}
    transcripts = {}
    for folder in folders:
        candidates = selection(records, [folder], True)
        for key, kana, phones, _, target, _ in entries(folder, "checks"):
            if key not in candidates or records[key]["target"] != target:
                continue
            score, name, quality, *rest = candidates[key]
            cost = risk(target, kana, phones, quality)
            result = [round(cost + score - quality, 5), name, cost, *rest]
            if key not in best or result < best[key]:
                best[key] = result
                transcripts[key] = kana
    return best, transcripts


def work(books, folders, label, threshold, mode):
    root = Path("scripts")
    items = {k: v for book in books for k, v in read("scripts/" + book).items()}
    winners, heard = takes(items, folders)
    if folders:
        store(root, label + "-takes", winners)
        print("best", len(winners), "of", len(items), Counter(v[1] for v in winners.values()))
        print("needs work:", [(v, sum(t[2] > v for t in winners.values())) for v in (.2,.3,.4,.6,.8,1,1.4,1.8,2.4)])
        store(root, label + "-review", {
            k: [items[k]["at"], items[k]["target"], heard[k], t[1], t[2]]
            for k, t in sorted(winners.items(), key=lambda row: -row[1][2])
        })
    script = {}
    for key, item in items.items():
        if key in winners and winners[key][2] < threshold:
            continue
        text = item[mode]
        if mode == "kana":
            # The reading has already resolved particles to わ and え. Keep lexical ha/he explicit.
            text = text.replace("は", "ハ").replace("へ", "ヘ")
        script[key] = text
    store(root, label, items)
    store(root, label + "-speech", script)
    print(label, mode, len(script), sum(len(t) for t in script.values()))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("name")
    ap.add_argument("books", nargs="+")
    ap.add_argument("--takes", nargs="*", default=[])
    ap.add_argument("--threshold", type=float, default=.44)
    ap.add_argument("--mode", choices=["kana", "speak"], default="speak")
    args = ap.parse_args()
    work(args.books, args.takes, args.name, args.threshold, args.mode)
