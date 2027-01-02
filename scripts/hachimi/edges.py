"""Prepare isolated edge clicks for a second, independent reading check."""
import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf

from lexicon import store
from planning import read

root = Path("reference")


def segments(path):
    x, rate = sf.read(path, dtype="float32")
    assert rate == 24000 and x.ndim == 1
    if len(x) < 240:
        return []
    frames = x[:len(x) // 240 * 240].reshape(-1, 240)
    energy = np.sqrt(np.mean(frames ** 2, axis=1))
    active = np.flatnonzero(energy > max(.00062, energy.max() * .012))
    gaps = np.flatnonzero(np.diff(active) >= 25) + 1
    if not len(gaps):
        return []
    spans = []
    for part in np.split(active, gaps):
        start, end = int(part[0]), int(part[-1]) + 1
        peak = round(float(energy[part].max() / energy.max()), 3)
        spans.append([start * 10, end * 10, peak, int(len(part)) * 10])
    return spans


def trim(spans):
    if len(spans) < 2:
        return
    first, last = 0, len(spans) - 1
    sustain = max(s[3] for s in spans)

    def short(s):
        lo, hi, peak, active = s
        return (active * 2.5 < sustain and hi - lo <= 220
                and (active <= 80 or peak <= .26 or active <= 130 and peak <= .5))
    while first < last and short(spans[first]):
        first += 1
    while last > first and short(spans[last]):
        last -= 1
    if first or last < len(spans) - 1:
        return max(0, spans[first][0] - 140) if first else 0, spans[last][1] + 145 if last < len(spans) - 1 else None


def prepare(group, scanned, choices, source):
    current = read(choices)
    folder = Path("quiet" + group)
    folder.mkdir(exist_ok=True)
    if scanned:
        rows = read("reference/isolated-" + group)
    else:
        bank = read(source)
        rows = []
        for key, take in current.items():
            word = bank[key]
            spans = segments(Path(take[1], key + ".wav"))
            if spans:
                rows.append([key, word["target"], (word["head"] if "head" in word else word["speak"]), take[2], take[1], spans])
        store(root, "isolated-" + group, rows)
    cuts = {}
    for key, _, _, _, name, spans in rows:
        bounds = trim(spans)
        if not bounds or name.startswith("quiet"):
            continue
        assert current[key][1] == name
        start, end = bounds
        x, rate = sf.read(Path(name, key + ".wav"), dtype="float32")
        clip = x[start*24:end*24 if end else None].copy()
        clip[:144] *= np.linspace(0, 1, 144)
        clip[-144:] *= np.linspace(1, 0, 144)
        path = folder / (key + ".wav")
        # The recognizer caches by take and word. Never pair a new edit with an old transcript.
        if path.exists():
            audio, old_rate = sf.read(path, dtype="float32")
            if old_rate != rate or not np.array_equal(audio, clip):
                raise ValueError(f"{path} differs from the previous edit; use a clean take directory")
        else:
            sf.write(path, clip, rate, subtype="FLOAT")
        cuts[key] = [name, start, end]
    store(root, "cuts-" + group, cuts)
    print(group, "isolated", len(rows), "candidates", len(cuts), flush=True)


def compare(group, apply, choices):
    current = read(choices)
    cuts = read("reference/cuts-" + group)
    folder = "quiet" + group
    names = {name for name, *_ in cuts.values()}

    def records(name):
        path = Path("ears", name, "checks.jsonl")
        if path.exists():
            for line in path.read_text("utf-8").splitlines():
                key, heard, _, stats, target, scores = json.loads(line)
                if key in cuts:
                    yield key, (heard, stats, target, scores)

    previous = {}
    for name in names:
        previous.update({key: rec for key, rec in records(name) if cuts[key][0] == name})
    checked = dict(records(folder))
    if apply and cuts.keys() - checked.keys():
        raise ValueError(f"{folder} has candidates that have not been transcribed")
    passed, review = [], []
    for key, (name, start, end) in cuts.items():
        if key not in previous or key not in checked:
            review.append(key)
            continue
        heard, stats, target, after = checked[key]
        before_text, _, text, before = previous[key]
        # A trailing stop can be the actual end of a word. Never drop a sound on amplitude alone.
        same = text == target and before_text == heard
        score = after[0] - after[3]
        base = before[0] - before[3]
        if (text == target and score <= base + .07 and after[1] <= before[1] + .09
                and after[2] <= before[2] + .09 and (same or score <= .15 or score + .15 < base)
                and stats[2] - stats[1] > 180):
            if current[key][1] not in (name, folder) or not Path(folder, key + ".wav").is_file():
                raise ValueError(f"Choice or file changed: {key}")
            passed.append(key)
            current[key][1] = folder
        else:
            review.append(key)
    store(root, "edge-pass-" + group, passed)
    store(root, "edge-review-" + group, review)
    if apply:
        store(Path(choices).parent, Path(choices).name, current)
    print(group, "checked", len(checked), "passed", len(passed), "review", len(review), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("groups")
    parser.add_argument("--scanned", action="store_true")
    parser.add_argument("--compare", action="store_true")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--story", action="store_true", help="Check a complete book or dialogue recording set")
    args = parser.parse_args()
    for group in [args.groups] if args.story else args.groups:
        choices = f"scripts/{group}-takes" if args.story else "reference/best-" + group
        if args.compare or args.apply:
            compare(group, args.apply, choices)
        else:
            prepare(group, args.scanned, choices, "scripts/" + group if args.story else "reference/items")
