import argparse
import hashlib
import json
import re
import unicodedata
from bisect import bisect_right
from collections import Counter, defaultdict
from pathlib import Path

VOLUMES = "akstnhmrx"


def volume(key):
    if key.startswith("ゔ"):
        return "a"
    return VOLUMES[bisect_right("かさたなはまら", key[0])]


def in_volume(ident, key):
    return "x" if ident.startswith("x") else volume(key)


def normalized(s):
    if s == "〜":
        return "なみだっしゅ"
    s = unicodedata.normalize("NFKC", s)
    return re.sub(
        r"[・、〜～＝=。.\-\s]", "", "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in s)
    )


def spoken(kana):
    text = kana.replace("を", "お")
    # A second copy of the same vowel is a length mark (ねぇ), not a glide (チェ).
    for same, small in [
        ("あかがさざただなはばぱまやらわゃ", "ぁ"),
        ("いきぎしじちぢにひびぴみり", "ぃ"),
        ("うくぐすずつづぬふぶぷむゆるゅ", "ぅ"),
        ("えけげせぜてでねへべぺめれ", "ぇ"),
        ("おこごそぞとどのほぼぽもよろょ", "ぉ"),
    ]:
        text = re.sub(f"(?<=[{same}]){small}ー?", "ー", text)
    return text


def dictionary(root):
    def groups(pattern):
        for name in sorted((root / "public/lexicon").glob(pattern + "-*.json")):
            yield from json.loads(name.read_bytes()).values()

    for group in groups("words"):
        for _, head, kana, *_ in group:
            yield "words", head, kana
    for on, kun, _, _, _, examples in groups("chars"):
        for reading in on + kun:
            kana = re.sub(r"[-.]", "", reading)
            if kana:
                yield "kanji", kana, kana
        for _, head, kana, *_ in examples:
            yield "compound", head, kana
    for group in groups("cn"):
        for word, kana, _, _, example in group[1]:
            yield "contrast", word, kana
            if example:
                yield "usage", example, example


def vocab(root, path):
    course = json.loads((root / ".work/vox/plan.json").read_bytes())
    voiced = {normalized(k) for k in course if re.fullmatch(r"[ぁ-ゖァ-ヶ・ー]+", k)}
    words = {}
    counts = Counter()
    for kind, head, kana in dictionary(root):
        if kind == "usage":
            continue
        text = normalized(kana)
        if not text or text in voiced or text in words:
            continue
        counts[kind] += 1
        words[text] = [head, kana]
    print(len(words), sum(map(len, words)), counts)
    store(path, "words", words)


def store(path, name, rows):
    (path / (name + ".json")).write_bytes(
        json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode()
    )


def plan_words(words, folder, course):
    changes = json.loads(Path(__file__).with_name("particles.json").read_bytes())
    groups = defaultdict(dict)
    bench = []
    items = {}
    for key, (head, kana) in sorted(words.items()):
        target = spoken(changes.get(key, key))
        ident = "w" + hashlib.sha256(key.encode()).hexdigest()[:14]
        assert ident not in items
        items[ident] = {"reading": key, "target": target, "head": head, "form": kana}
        line = (
            unicodedata.normalize("NFKC", kana)
            if key == target and re.fullmatch(r"[ァ-ヶー・]+", kana)
            else target
        )
        if len(line) <= 3:
            line = "「" + "".join(chr(ord(c) + 96) if "ぁ" <= c <= "ゖ" else c for c in line) + "」"
        text = line.replace("ぢ", "じ").replace("ヂ", "ジ") + "。"
        n = len(text) - 1
        size = "short" if n <= 11 else "phrase" if n <= 21 else "long"
        portion = volume(key)
        groups[f"words-{portion}-{size}"][ident] = text
        if size == "short" and 5 <= len(target) <= 9 and ident[1:4] < "021":
            bench.append((ident, text))
    known = set(words) | {normalized(k) for k in course if re.fullmatch(r"[ぁ-ゖァ-ヶ・ー]+", k)}
    examples = json.loads(Path(__file__).with_name("examples.json").read_bytes())
    for example, pronunciation in examples.items():
        key = normalized(example)
        if key in known or example in course:
            continue
        target = spoken(normalized(pronunciation))
        ident = "x" + hashlib.sha256(key.encode()).hexdigest()[:14]
        assert ident not in items
        items[ident] = {"reading": key, "target": target, "head": example, "form": pronunciation}
        text = pronunciation.replace("ぢ", "じ").replace("ヂ", "ジ") + "。"
        size = "short" if len(text) <= 12 else "phrase" if len(text) <= 22 else "long"
        groups["words-x-" + size][ident] = text
        known.add(key)
    sample = dict(sorted(bench)[:384])
    store(folder, "bench", sample)
    store(folder, "items", items)
    for k, v in groups.items():
        store(folder, k, v)
    print(len(items), "tokens", len(sample), "in benchmark")
    print(sorted((k, len(v)) for k, v in groups.items()))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    p.add_argument("--output", type=Path, default=Path.cwd())
    p.add_argument("--existing", action="store_true")
    args = p.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    if not args.existing:
        vocab(args.root, args.output)
    plan_words(
        json.loads((args.output / "words.json").read_bytes()),
        args.output,
        json.loads((args.root / ".work/vox/plan.json").read_bytes()),
    )
