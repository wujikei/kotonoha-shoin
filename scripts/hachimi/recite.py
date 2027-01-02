"""Turn the readings printed in the edition into a Japanese recording script."""

import argparse
import hashlib
import json
import re
import unicodedata
from bisect import bisect_left
from collections import defaultdict
from difflib import SequenceMatcher
from functools import cache
from itertools import accumulate
from pathlib import Path

from lexicon import store
from planning import hira, only

RUBY = re.compile(r"￹([^￺]+)￺([^￻]+)￻")
ORTHOGRAPHY = {
    "chumon": {"RESTAURANT": "レストラン", "WILDCAT HOUSE": "ワイルドキャット・ハウス",
                "一分も": "イチブも"},
    "matasaburo": {"25－12＝": "二十五ひく十二イコール", "17×4＝": "十七かける四イコール",
                   "十分休み": "ジュップンヤスミ", "一二年生": "イチニネンセイ",
                   "二百十日": "ニヒャクトオカ", "一二三": "イチ、ニ、サン"},
    "gingatetsudou": {"蝎": "サソリ", "三角標": "サンカクヒョウ", "一時間": "イチジカン"},
    "budori": {"十分ばかり": "ジュップンばかり"},
    "gon": {"兵十": "ヒョウジュウ", "とり落し": "とりオトシ",
            "はりきり網": "ハリキリアミ", "今戸口": "イマトグチ", "思わっしゃって": "オモワッシャッテ",
            "ごん狐": "ゴンギツネ", "ぬすと狐": "ヌストギツネ", "ひがん花": "ヒガンバナ",
            "はなれ": "ハナレ", "二、三日": "ニ、サンニチ", "二、三ぼん": "ニ、サンボン"},
    "momotaro": {"キョウ川": "キョウカワ", "ヒきツれて": "ヒキツレテ", "あッは": "アッハ"},
    "kintaro": {"四テンノウ": "シテンノウ", "一ケンヤ": "イッケンヤ"},
    "urashima": {"あるき出し": "アルキダシ", "りゅう宮": "リュウグウ", "降りウズ": "フリウズ",
                 "家なぞは": "イエナゾワ", "舟うた": "フナウタ",
                 "さまはいって": "サマワイッテ", "かめはいって": "カメワイッテ"},
    "issun": {"一ポン": "イッポン", "一ピキ": "イッピキ", "一シャク": "イッシャク",
              "こんどはいっそう": "コンドワイッソウ"},
    "kuma": {"じゃぃ": "じゃい"},
    "goshu": {"弾き": "ヒキ", "弾い": "ヒイ", "弾く": "ヒク"},
    "hanasaki": {"花咲かじじい": "ハナサカジジイ", "おじいさんはいって": "オジイサンワイッテ"},
    "rousoku": {"一目": "ヒトメ"},
    "agni": {"一目": "ヒトメ", "御守り": "オマモリ", "間中": "アイダジュウ",
             "私": "ワタシ", "一時は往来": "イットキは往来", "五分前": "ゴフンマエ"},
    "lamp": {"東坊": "トウボウ", "番頭": "バントウ", "腕木": "ウデギ", "今家": "イマイエ",
             "御世話": "オセワ"},
    "yamaotoko": {"陳": "チン"},
}
COMMON = {
    "二三発": "ニサンパツ", "二三べん": "ニサンベン", "五六ぺん": "ゴロッペン", "五六本": "ゴロッポン",
    "二三本": "ニサンボン", "二三段": "ニサンダン", "二三枚": "ニサンマイ", "二三度": "ニサンド",
    "四五人": "シゴニン", "五六人": "ゴロクニン", "六七人": "ロクシチニン", "七八人": "シチハチニン",
    "三四人": "サンヨニン", "三四日": "サンヨッカ", "五六日": "ゴロクニチ", "三四年前": "サンヨネンマエ",
    "二三十匹": "ニサンジュッピキ", "五六十人": "ゴロクジュウニン", "六七十": "ロクシチジュウ",
    "五六枚": "ゴロクマイ", "六七台": "ロクシチダイ", "五六丁": "ゴロクチョウ",
    "二三歩": "ニサンポ", "四五へん": "シゴヘン",
    "云っ": "いっ", "云い": "いい", "云う": "いう", "云え": "いえ", "云わ": "いわ",
    "おっ母": "オッカア", "一たい": "イッタイ", "一ぱい": "イッパイ", "一しょ": "イッショ",
    "一寸": "ちょっと", "小狐": "コギツネ", "向うから": "ムコウから",
    "ははあ": "ハハア", "ははん": "ハハン", "ははア": "ハハア", "はッは": "ハッハ",
    "はいっ": "ハイッ", "はいっこう": "ワイッコウ",
}


def kana(word):
    return "".join(chr(ord(c) + 96) if "ぁ" <= c <= "ゖ" else c for c in word)


def substitute(text, mapping):
    if not mapping:
        return text
    pattern = "|".join(map(re.escape, sorted(mapping, key=len, reverse=True)))
    return re.sub(pattern, lambda m: mapping[m[0]], text)


def readings(book, lines):
    marked = defaultdict(set)
    for text in lines:
        for base, guide in RUBY.findall(text):
            if len(base) > 1 and re.search("[一-鿿]", base) and base not in ("先生", "一人", "二人"):
                marked[base].add(kana(guide))
    # Repeated names are usually glossed only where the character is introduced.
    mapping = {word: next(iter(forms)) for word, forms in marked.items() if len(forms) == 1}
    if book != "issun":
        mapping.update(COMMON)
    else:
        mapping.update({k: v for k, v in COMMON.items() if k != "一寸"})
    mapping.update(ORTHOGRAPHY.get(book, {}))

    def guide(text):
        if book == "agni" and ("コノ" in text or "ソウシテ" in text):
            text = hira(text).replace("あぐに", "アグニ").replace("神", "カミ").replace("私", "ワタクシ")
        clean = RUBY.sub(lambda m: kana(m[2]), text)
        if "￹" in clean or "@" in clean:
            raise ValueError(text)
        if book == "nekoyaku":
            clean = modernize(clean)
        return substitute(clean, mapping)
    return guide


def modernize(text):
    text = substitute(text, {
        "シユス": "シュス", "ラシヤ": "ラシャ", "シウチヤウ": "シュウチョウ",
        "ヒヨウガネズミ": "ヒョウガネズミ", "グアヒ": "グアイ", "ケンクワ": "ケンカ",
        "コハ": "コワ", "スナハ": "スナワ", "ヰガイ": "イガイ", "じや": "じゃ",
        "カう": "こう", "かへつて": "かえって", "きやう": "きょう", "ちやうど": "ちょうど",
        "かうして": "こうして", "かういふ": "こういう", "つて": "って", "つた": "った",
        "きつと": "きっと", "じつと": "じっと", "やつと": "やっと", "いつしよ": "いっしょ",
        "ちよつと": "ちょっと", "ずゐぶん": "ずいぶん", "じろつと": "じろっと",
        "もつと": "もっと", "びつくり": "びっくり", "まつすぐ": "まっすぐ", "まつ赤": "まっか",
        "しよ": "しょ", "さう": "そう", "いふ": "いう", "云ひ": "いい", "言ひ": "いい",
        "云ふ": "いう", "言ふ": "いう", "やう": "よう", "しまひ": "しまい", "しまへ": "しまえ",
        "はひ": "はい", "さはり": "さわり", "答へ": "答え", "考へ": "考え",
        "思は": "思わ", "かまひ": "かまい", "拾はう": "拾おう", "まへ": "まえ",
        "たくつ": "たくっ", "はう": "ほう", "ゐ": "い", "ゑ": "え", "ぢや": "じゃ",
        "ぐらゐ": "ぐらい", "酸つぱ": "すっぱ", "もしやもしや": "もしゃもしゃ",
    })
    return re.sub(r"(.)ゝ", r"\1\1", text).replace("とゞ", "とど")


def parse(annotated):
    import pyopenjtalk
    tokens = []
    for node in pyopenjtalk.run_frontend(annotated):
        word = node["string"]
        pron = hira(node["pron"].replace("’", ""))
        if pron in ("、", "？", "！"):
            if tokens:
                if any(c in "。？！" for c in word):
                    tokens[-1][3] = word[0]
                elif not tokens[-1][3]:
                    tokens[-1][3] = "、"
            continue
        read = hira(node["read"])
        if len(read) == len(pron):
            pron = "".join(b if a == "ー" and b in "あいうえお" else a for a, b in zip(pron, read))
        elif pron == "ー":
            pron = read
        if not only(pron):
            raise ValueError(node)
        if re.search(r"[0-9０-９]", word) or (word in ("二", "九") and word not in annotated):
            word = pron
        tokens.append([word, pron.replace("を", "お"), node["pos"], ""])
    return tokens


def beats(s):
    return len(re.sub("[ゃゅょぁぃぅぇぉ]", "", s))


def split(sentence):
    n = len(sentence)
    # A breath at a comma costs less than separating a noun and its particle.
    cost = [0.0] + [float("inf")] * n
    prev = [-1] * (n + 1)
    for start in range(n):
        length = 0
        for i in range(start, n):
            word, pron, pos, punct = sentence[i]
            length += beats(pron)
            if length > 43 and i > start:
                break
            cut = 0
            if i + 1 < n and not punct:
                cut = 5 if pos == "助詞" else 11
                if sentence[i+1][2] in ("助動詞", "助詞") or pos == "接頭詞":
                    cut += 40
            price = cost[start] + 4 + cut + max(0, 11 - length) ** 2 / 7 + max(0, length - 32) ** 2 / 24
            if price < cost[i+1]:
                cost[i+1] = price
                prev[i+1] = start
    parts = []
    while n > 0:
        start = prev[n]
        parts.append(sentence[start:n])
        n = start
    yield from reversed(parts)


def shape(tokens):
    chunks = []
    first = 0
    for n, (_, _, _, tail) in enumerate(tokens):
        if tail and tail in "。？！":
            chunks.extend(split(tokens[first:n+1]))
            first = n + 1
    chunks.extend(split(tokens[first:]))
    for chunk in chunks:
        stop = chunk[-1][3]
        end = stop if stop in ("？", "！", "、") else "。"
        def render(index):
            words = "".join(t[index]+t[3] for t in chunk[:-1]) + chunk[-1][index]
            return words + end
        yield {"speak": render(0), "kana": render(1), "target": only(render(1)),
               "gap": {"。": 330, "？": 390, "！": 360, "、": 155, "": 76}[stop]}


def normalized(s):
    return re.sub(r"[\W_]", "", hira(unicodedata.normalize("NFKC", s)))


def phrase_offsets(line, guide, parts):
    if len(parts) == 1:
        return [0]
    spoken = [normalized(p["speak"]) for p in parts]
    ends = list(accumulate(map(len, spoken)))[:-1]
    full = "".join(spoken)
    printed = normalized(guide(line))
    positions = {}
    if full == printed:
        positions = dict(zip(ends, ends))
    else:
        # The speech frontend sometimes expands numerals. Map only unambiguous cuts.
        for a, b, n in SequenceMatcher(None, full, printed, autojunk=False).get_matching_blocks():
            for end in ends:
                if a <= end < a+n or (a < end == a+n and end not in positions):
                    positions[end] = b + end - a
    raw = []
    lead = None
    for match in re.finditer(RUBY.pattern + r"|.", line):
        value = match[0]
        if value in "「『（【“‘〔":
            if lead is None:
                lead = match.start()
        elif normalized(value):
            raw.append(match.start() if lead is None else lead)
            lead = None

    @cache
    def length(index):
        return len(normalized(guide(line[:index])))

    starts = [0]
    for end in ends:
        goal = positions.get(end, -1)
        index = bisect_left(raw, goal, key=length)
        if index >= len(raw) or length(raw[index]) != goal:
            raise ValueError(("Cannot align phrase", line, end))
        # JS slices count UTF-16 code units, including the edition's inline ruby delimiters.
        starts.append(len(line[:raw[index]].encode("utf-16-le")) // 2)
    if sorted(set(starts)) != starts:
        raise ValueError(("Two phrases at the same printed location", line))
    return starts


def source(root, key):
    return json.loads((root / "public/books" / (key + ".json")).read_bytes())["pages"]


def plan(root, book):
    pages = source(root, book)
    guide = readings(book, [line for page in pages for line in page["lines"]])
    items = {}
    for pn, page in enumerate(pages):
        for ln, raw in enumerate(page["lines"]):
            text = guide(raw)
            if text == "＊":
                continue
            phrases = list(shape(parse(text)))
            if not phrases:
                raise ValueError((book, pn, ln, text))
            phrases[-1]["gap"] = 490
            offsets = phrase_offsets(raw, guide, phrases)
            for part, phrase in enumerate(phrases):
                name = f"{book}-{pn}-{ln}-{part}"
                stamp = hashlib.sha256((name + phrase["speak"] + phrase["target"]).encode()).hexdigest()
                items["b" + stamp[:16]] = {"at": name, "offset": offsets[part], **phrase}
    return items


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("books", nargs="+")
    args = parser.parse_args()
    Path("scripts").mkdir(exist_ok=True)
    for book in args.books:
        records = plan(args.root, book)
        store(Path("scripts"), book, records)
        print(book, len(records), sum(beats(r["target"]) for r in records.values()), flush=True)
