"""After edge review, replace split words with complete readings, never spliced syllables."""
import argparse
from pathlib import Path

from anchors import katakana
from choose import entries
from edges import segments
from lexicon import store, VOLUMES
from planning import read
from proof import selection

ROOT = Path("reference")


def whole(g, apply=False, approved=None):
    source = read("reference/items")
    best = read("reference/best-" + g)
    if approved is not None:
        for name in set(approved.values()):
            subset = {k: source[k] for k, folder in approved.items() if folder == name and k in best}
            if name == "quiet" + g:
                cuts = read("reference/cuts-" + g)
                for k in subset:
                    if k not in cuts or not Path(name, k + ".wav").is_file():
                        raise ValueError(("Missing reviewed clip", k))
                    best[k][1] = name
                continue
            fresh = selection(subset, [name], True)
            if not subset or fresh.keys() != subset.keys():
                raise ValueError((name, subset.keys() - fresh.keys()))
            best.update(fresh)
        if not approved.keys() <= best.keys():
            raise ValueError("Approved a word outside this volume")
        store(ROOT, "best-" + g, best)
        print("approved", len(approved))
        return
    broken = {k for k, *rest in read("reference/isolated-" + g) if not best[k][1].startswith("quiet")}
    if not apply:
        words = {}
        for k, record in best.items():
            if k not in broken and record[2] < 1.9 and record[-1] < .7:
                continue
            target = source[k]["target"].replace("ぢ", "じ")
            # The model handles single-mora particles and the first うん in compounds better in katakana.
            words[k] = katakana(target) + "。"
        store(ROOT, "whole-" + g, words)
        print(g, len(words), "including", len(broken), "with gaps")
        return
    items = {k: source[k] for k in read("reference/whole-" + g)}
    remaining = set(broken)
    replaced = []
    new = "ito" + g
    checked = {k for k, *_ in entries(new, "checks")}
    if items.keys() - checked:
        raise ValueError(("missing retakes", items.keys() - checked))
    for name in [new, "shelf" + g, "uta" + g, "aki" + g, "mai" + g]:
        # A silent retake is a rejected candidate, not a reason to drop the previous reading.
        candidates = selection(items, [name], True)
        for k, trial in candidates.items():
            current = best[k]
            if current[1] == name:
                continue
            if trial[0] >= current[0] + (.28 if k in remaining else 0):
                continue
            if trial[-1] > current[-1] or segments(Path(name, k + ".wav")):
                continue
            best[k] = trial
            remaining.discard(k)
            replaced.append(k)
    store(ROOT, "best-" + g, best)
    store(ROOT, "whole-review-" + g, sorted(remaining))
    print(g, len(set(replaced)), "new selections,", len(remaining), "gaps left")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("volume", choices=VOLUMES)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--apply", action="store_true")
    mode.add_argument("--approve")
    args = p.parse_args()
    whole(args.volume, args.apply, read(args.approve) if args.approve else None)
