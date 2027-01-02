"""Find word-initial ha/he mistaken for particles, and audition complete retakes."""
import argparse
import hashlib
import re
from pathlib import Path

from anchors import katakana
from choose import entries
from edges import segments
from lexicon import VOLUMES, store
from planning import read
from proof import selection

FOLDER = Path("reference")


def comparable(yomi):
    for letters, extension in (
        ("かがさざただなはばぱまらやあ", "あ"), ("いきぎしじちぢにひびぴみり", "い"),
        ("うくぐすずつぬふぶぷむゆるゅ", "う"), ("えけげせぜてでねへべぺめれ", "い"),
        ("おこごそぞとどのほぼぽもろよょ", "う"),
    ):
        yomi = re.sub("([" + letters + "])" + extension, r"\1ー", yomi)
    return yomi.replace("ー", "").replace("を", "お")


def particle(target, heard):
    for a, b in (("は", "わ"), ("へ", "え")):
        if target.count(a) > heard.count(a) and target.count(b) < heard.count(b):
            return True
    return False


def words(choices):
    checked = {}
    for name in sorted({v[1] for v in choices.values()}):
        for key, heard, _, _, target, _ in entries(name, "checks"):
            if key in choices and choices[key][1] == name:
                checked[key] = (comparable(target), comparable(heard))
    return checked


def plan(tag, members, items):
    targets = {}
    for group in members:
        best = read("reference/best-" + group)
        batch = {}
        for key, (target, heard) in words(best).items():
            if particle(target, heard) or (group == "x" and target != heard and best[key][2] >= .75):
                batch[key] = group
        print(group, len(batch), flush=True)
        targets.update(batch)
    store(FOLDER, tag + "-base", targets)
    kanji, kana = {}, {}
    for key in targets:
        row = items[key]
        text = row["target"].replace("ぢ", "じ")
        written = row["head"].replace("〜", "").replace("～", "").rstrip("。")
        if not written or not re.search("[一-龯ぁ-ゖァ-ヶ]", written) or len(written) > len(text) + 6:
            written = katakana(text)
        kanji[key] = written + "。"
        # Keep the rest of the phrase legible to the tokenizer, including any real particles.
        if "は" in text or "へ" in text:
            kana[key] = text.replace("は", "ハ").replace("へ", "ヘ") + "。"
        else:
            kana[key] = "「" + katakana(text) + "」。"
    for name, script in (("head", kanji), ("clear", kana)):
        store(FOLDER, tag + "-" + name, script)
    print(tag, len(targets), "readings to compare")


def compare(tag, items):
    targets = read("reference/" + tag + "-base")
    subset = {k: items[k] for k in targets}
    best = {}
    for g in set(targets.values()):
        existing = read("reference/best-" + g)
        best.update({k: existing[k] for k, group in targets.items() if group == g})
    heard = words(best)
    alternatives = {}
    for suffix in ["head", "clear"]:
        name = tag + suffix
        takes = selection(subset, [name], True)
        results = words(takes)
        for k, take in takes.items():
            if k not in heard or take[-1] > (best[k][-1] or 0) + .08 or take[5] < .92:
                continue
            target, old = heard[k]
            actual = results[k][1]
            if not actual or particle(target, actual) or segments(Path(name, k + ".wav")):
                continue
            if actual == target or take[2] < best[k][2] or particle(target, old):
                alternatives.setdefault(k, []).append((actual != target, take[0], name, actual, take[2]))
    report = {}
    for k in targets:
        if k not in heard:
            continue
        target, old = heard[k]
        other = sorted(alternatives.get(k, []))
        choice = ""
        if other:
            different, score, folder, new, quality = other[0]
            if (not different and score < best[k][0] + .25) or (quality < best[k][2] - .12 and score < best[k][0]):
                choice = folder
        report[k] = [targets[k], items[k]["head"], items[k]["target"], best[k][1], old, best[k][2],
                     choice, other, particle(target, old)]
    store(FOLDER, tag + "-report", report)
    print(len(report), "readings checked;", sum(bool(r[6]) for r in report.values()), "recommended")


def export(tag, items, root):
    from bindery import flac

    choices = read("reference/" + tag + "-edits")
    folder = root / "public/pronunciation"
    folder.mkdir(exist_ok=True, parents=True)
    manifest = root / "src/data/pronunciation.json"
    mapping = read(str(manifest.with_suffix(""))) if manifest.exists() else {}
    for key, name in choices.items():
        data = flac(Path(name, key + ".wav"))
        stem = hashlib.sha256(data).hexdigest()[:20]
        (folder / (stem + ".flac")).write_bytes(data)
        mapping[items[key]["reading"]] = stem
    store(manifest.parent, manifest.stem, dict(sorted(mapping.items())))
    print(len(choices), "readings updated,", len(mapping), "corrections")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("tag")
    command = parser.add_mutually_exclusive_group(required=True)
    command.add_argument("--plan")
    command.add_argument("--compare", action="store_true")
    command.add_argument("--export", type=Path, metavar="ROOT", help="Publish retakes without invalidating an installed dictionary")
    args = parser.parse_args()
    if not re.fullmatch("[a-z0-9]+", args.tag):
        raise ValueError(args.tag)
    source = read("reference/items")
    if args.export:
        export(args.tag, source, args.export)
    elif args.compare:
        compare(args.tag, source)
    else:
        if not set(args.plan) <= set(VOLUMES):
            raise ValueError(args.plan)
        plan(args.tag, args.plan, source)
