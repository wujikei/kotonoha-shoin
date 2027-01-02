"""Index existing word senses and narrated phrases without duplicating their audio."""
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from sudachipy import dictionary

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src/data"
PUBLIC = ROOT / "public"
LEXICON = PUBLIC / "lexicon"
SHARDS = 64


def read(path):
    return json.loads(path.read_bytes())


def save(path, obj):
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.write_bytes(raw)
    return hashlib.sha256(raw).hexdigest()[:12]


def kana(s):
    return "".join(chr(ord(c)-96) if "ァ" <= c <= "ヶ" else c
                   for c in unicodedata.normalize("NFKC", s))


def lexicon(index):
    examples = defaultdict(set)
    for part in sorted(LEXICON.glob("notes-*.json")):
        for ident, entry in read(part).items():
            for vi, vt, _ in entry.get("pair", []):
                examples[vi, vt].add(ident)
    needed = {key for pair in examples.values() for key in pair}
    items, forms = defaultdict(dict), defaultdict(dict)
    for part in sorted(LEXICON.glob("words-*.json")):
        for term, values in read(part).items():
            for row in values:
                ident, word, reading = row[:3]
                if kana(word) != term:
                    continue
                items[word].setdefault(kana(reading), row)
                if ident in needed:
                    forms[ident].setdefault(word, row)

    for lines, pair in examples.items():
        if len(pair) != 2:
            raise ValueError(pair)
        for left, right in (sorted(pair), sorted(pair, reverse=True)):
            candidates = [(a, b) for a in forms[left].values() for b in forms[right].values()
                          if lines[0].endswith(a[1]) and lines[1].endswith(b[1])]
            if not candidates:
                continue
            vi, vt = max(candidates, key=lambda rows: len(rows[0][1]) + len(rows[1][1]))
            for source, target in ((vi, vt), (vt, vi)):
                index[source[1]]["p"].append([source[0], kana(source[2]), target, *lines])
            break

    for part in sorted(LEXICON.glob("cn-*.json")):
        for term, (_, choices, _) in read(part).items():
            for word, reading, _, _, example in choices:
                if example or len(choices) > 1:
                    key = [term, kana(reading)]
                    if key not in index[word]["c"]:
                        index[word]["c"].append(key)
    return items


def recordings():
    for book, entry in read(DATA / "recitals.json").items():
        pages = read(PUBLIC / "books" / (book + ".json"))["pages"]
        for p, (leaf, track) in enumerate(zip(pages, entry["pages"], strict=True)):
            cues = track["phrases"]
            for i, (_, line, start) in enumerate(cues):
                raw = leaf["lines"][line].encode("utf-16-le")
                end = cues[i+1][2] if i+1 < len(cues) and cues[i+1][1] == line else len(raw)//2
                text = raw[2*start:2*end].decode("utf-16-le").strip()
                if "￺@" not in text:
                    yield book, p, i, text

    for book, stem in [("tebukuro", "lantern"), ("yamanashi", "yamanashi")]:
        text = (ROOT / "content" / (book + ".txt")).read_text("utf-8")
        lines = [s[2:].split(" | ")[0] for s in text.splitlines() if s and s[0] not in "#+?"]
        total = sum(len(t["starts"]) for t in read(DATA / (stem + "Audio.json")))
        assert len(lines) == total
        for i, line in enumerate(lines):
            yield book, -1, i, re.sub(r"([一-龯々]+)\[([^\]]+)]", r"￹\1￺\2￻", line)


def extract(tokens, lookup):
    used = set()
    for token in tokens:
        pos = token.part_of_speech()
        if pos[0] not in ("名詞", "動詞", "形容詞", "副詞", "形状詞") or pos[1] in ("固有名詞", "数詞"):
            continue
        head, text = token.dictionary_form(), token.surface()
        if head in used or head not in lookup or len(head) < 2 and not re.search("[一-龯]", head):
            continue
        readings = lookup[head]
        row = readings.get(kana(token.reading_form()))
        if not row and pos[0] in ("形容詞", "動詞") and len(readings) == 1:
            row = next(iter(readings.values()))
        if row:
            used.add(head)
            yield text, row


def concordance(index, lookup):
    tokenizer = dictionary.Dictionary().tokenizer()
    lines = defaultdict(dict)
    for book, page, cue, annotated in recordings():
        plain = re.sub("￹([^￺]+)￺[^￻]+￻", r"\1", annotated)
        words = list(extract(tokenizer.tokenize(plain), lookup))
        for form, row in words:
            ident, head, reading = row[:3]
            if form not in plain or len(plain) < 5:
                continue
            peers = [other for _, other in words if other[0] != ident and other[1] not in
                     ("する", "ある", "いる", "なる", "こと", "もの", "よう", "れる", "できる", "ない")]
            peers.sort(key=lambda other: (not other[4], -len(other[1])))
            score = (int(plain.rstrip("」』").endswith(("。", "？", "！"))) * 4
                     + int(plain.startswith(("「", "『"))) * 2 + int(form == head) * 2
                     + int(bool(peers)) - abs(22-len(plain))/12)
            options = lines[head, kana(reading)]
            hit = [kana(reading), book, page, cue, annotated, form, peers[:2]]
            if book not in options or score > options[book][0]:
                options[book] = score, hit

    for (head, _), options in lines.items():
        # A longer anthology should never displace its guided, line-by-line readings.
        best = sorted(options.values(), key=lambda it: (it[1][2] >= 0, -it[0]))
        index[head]["b"].extend(item for _, item in best)


def build():
    index = defaultdict(lambda: defaultdict(list))
    concordance(index, lexicon(index))
    parts = [{} for _ in range(SHARDS)]
    totals = Counter()
    for word, groups in sorted(index.items()):
        parts[ord(word[0]) % SHARDS][word] = groups
        for group, refs in groups.items():
            totals[group] += len(refs)
    output = PUBLIC / "weave"
    output.mkdir(exist_ok=True)
    hashes = [save(output / f"{i}.json", part) for i, part in enumerate(parts)]
    save(DATA / "weave.json", hashes)
    print(len(index), "headwords", totals, "largest shard:", max(f.stat().st_size for f in output.glob("*.json")))


if __name__ == "__main__":
    build()
