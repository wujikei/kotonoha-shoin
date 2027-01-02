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
    "chumon": {"RESTAURANT": "レストラン", "WILDCAT HOUSE": "ワイルドキャット・ハウス", "一分も": "イチブも",
               "腹はス": "ハラワス", "腹が空い": "ハラガスイ", "すすきの中": "ススキノナカ", "山猫軒": "ヤマネコケン", "当軒": "トウケン",
               "はきもの": "ハキモノ", "室": "ヘヤ", "これはね": "コレワネ", "よく気が": "ヨクキガ", "お互": "オタガイ",
               "書きよう": "カキヨウ", "一声": "ヒトコエ", "からだ中": "カラダジュウ", "ぐゎあ": "グワア"},
    "matasaburo": {"一ぽんみち": "イッポンミチ", "一とこ": "ヒトトコ", "二っつ": "フタッツ", "一けん": "イッケン",
                   "25－12＝": "二十五ひく十二イコール", "17×4＝": "十七かける四イコール", "十分休み": "ジュップンヤスミ",
                   "一二年生": "イチニネンセイ", "二百十日": "ニヒャクトオカ", "一二三": "イチ、ニ、サン", "泣いで": "ナイデ",
                   "出はっ": "デハッ", "服も着で": "フクモキデ", "石ぶっつ": "イシブッツ", "きよの間": "キヨノアイダ",
                   "あるき出し": "アルキダシ", "ははきもの": "ワハキモノ", "木ペン借せ": "キペンカセ", "水泳ぎ": "ミズオヨギ",
                   "したはんけち": "シタハンケチ", "腕木": "ウデギ", "ざわざわ波": "ザワザワナミ", "きのう小屋": "キノウコヤ",
                   "お日さん": "オヒサン", "早ぐ": "ハヤグ", "行ぐ": "イグ", "外さ": "ソトサ", "馬おっかな": "ウマオッカナ",
                   "馬を追": "ウマをオ", "馬出はる": "ウマデハル", "強そう": "ツヨソウ", "一足進": "ヒトアシスス", "消さな": "ケサナ",
                   "倒さな": "タオサナ", "網を": "アミを", "一あし水": "ヒトアシミズ", "いちばん中": "イチバンナカ",
                   "あいて手を": "アイテテを", "いちばん上": "イチバンウエ", "石だか": "イシダカ", "夜あけ方": "ヨアケガタ",
                   "掃ぐ": "ハグ", "呼ばっ": "ヨバッ", "河原": "カワラ", "野馬": "ノウマ"},
    "gingatetsudou": {"一フクロ": "ヒトフクロ", "一ピキ": "イッピキ", "二十ピキ": "ニジュッピキ", "三十ピキ": "サンジュッピキ",
                      "角砂糖": "カクザトウ", "わたしぁ": "ワタシャ", "なけぁ": "ナキャ", "になれぁ": "ニナリャ",
                      "あの夏中": "あのナツジュウ", "額に": "ヒタイに", "一足さき": "ヒトアシサキ", "一あし": "ヒトアシ", "一とこ": "ヒトトコ",
                      "蝎": "サソリ", "三角標": "サンカクヒョウ", "一時間": "イチジカン", "まっ赤": "マッカ", "星しか": "ホシしか",
                      "どれ位": "ドレクライ", "活版処": "カッパンジョ", "手にもった": "テにもった", "北の方": "キタノホウ",
                      "信号標": "シンゴウヒョウ", "一そう勢よく": "イッソウイキオイヨク", "天気輪": "テンキリン",
                      "小さな林": "小さなハヤシ", "集りか": "アツマリか", "車室": "シャシツ", "緑や": "ミドリや",
                      "はね上り": "ハネアガリ", "四辺形": "シヘンケイ", "、風にさら": "、カゼにさら", "風にひる": "カゼにひる",
                      "月長石": "ゲッチョウセキ", "幸なん": "サイワイなん", "青光": "アオビカリ", "少し水銀": "スコシスイギン",
                      "塩水": "シオミズ", "何鳥": "ナニドリ", "雁": "ガン", "第一手数": "ダイイチテスウ", "手数": "テスウ",
                      "それはね、": "ソレワネ、", "降りなけぁ": "オリナキャ", "同じいろ": "オナジイロ", "白鳥区": "ハクチョウク",
                      "時々": "トキドキ", "波ばかり": "ナミばかり", "風につれ": "カゼにつれ", "神のお前": "カミノオマエ",
                      "一もり": "ヒトモリ", "ひるの間": "ヒルノアイダ", "向うとこっち": "ムコウトコッチ", "環の雲": "ワノクモ",
                      "い顔をその": "いカオをその", "腕木": "ウデギ", "一さんに": "イッサンニ", "洲にでも": "スにでも",
                      "植った家": "ウワッタイエ", "風にフか": "カゼにフか"},
    "budori": {"病院らしい室": "病院らしいヘヤ", "観測小屋": "カンソクゴヤ",
               "火山局技師": "カザンキョクギシ", "一ふくろ": "ヒトフクロ", "二言": "フタコト", "一セキ": "イッセキ",
               "十分ばかり": "ジュップンばかり", "ひるの間": "ヒルノアイダ", "ぼんやり家へ": "ボンヤリイエへ", "網を": "アミを",
               "網は": "アミは", "たべ物": "タベモノ", "水下": "ミズシモ", "一枝ごと": "ヒトエダゴト", "一足出": "ヒトアシデ",
               "一目": "ヒトメ", "数箇": "スウカ", "大きな室": "大きなヘヤ", "その室": "そのヘヤ", "中からせい": "ナカからせい",
               "今のはぼく": "イマノワボク", "草地": "クサチ", "すぐ上": "スグウエ", "だんだん日": "ダンダンヒ", "よく気を": "ヨクキを",
               "一人島": "ヒトリシマ", "日や月": "ヒヤツキ", "アカい人": "アカイヒト"},
    "gon": {"兵十": "ヒョウジュウ", "とり落し": "とりオトシ", "はりきり網": "ハリキリアミ", "今戸口": "イマトグチ",
            "思わっしゃって": "オモワッシャッテ", "ごん狐": "ゴンギツネ", "ぬすと狐": "ヌストギツネ", "ひがん花": "ヒガンバナ",
            "はなれ": "ハナレ", "二、三日": "ニ、サンニチ", "二、三ぼん": "ニ、サンボン"},
    "momotaro": {"キョウ川": "キョウカワ", "ヒきツれて": "ヒキツレテ", "あッは": "アッハ"},
    "kintaro": {"四テンノウ": "シテンノウ", "一ケンヤ": "イッケンヤ"},
    "urashima": {"あるき出し": "アルキダシ", "りゅう宮": "リュウグウ", "降りウズ": "フリウズ", "家なぞは": "イエナゾワ",
                 "舟うた": "フナウタ", "さまはいって": "サマワイッテ", "かめはいって": "カメワイッテ"},
    "issun": {"一ポン": "イッポン", "一ピキ": "イッピキ", "一シャク": "イッシャク", "こんどはいっそう": "コンドワイッソウ"},
    "kuma": {"額に": "ヒタイに",
             "じゃぃ": "じゃい", "なめとこ山": "ナメトコヤマ", "大空滝": "オオゾラタキ", "した気味": "シタキミ", "さん谷": "サンタニ",
             "カメレオン印": "カメレオンジルシ", "一足また": "ヒトアシマタ", "ガラス板": "ガラスイタ", "寒水石": "カンスイセキ",
             "という風": "トイウフウ", "緑や": "ミドリヤ", "峯々": "ミネミネ"},
    "goshu": {"額に": "ヒタイに", "二いろ風": "フタイロカゼ", "一ピキ": "イッピキ",
              "弾き": "ヒキ", "弾い": "ヒイ", "弾く": "ヒク", "係り": "カカリ", "君には": "キミニワ",
              "金星音楽団": "キンセイオンガクダン", "まっ赤": "マッカ", "いう風": "イウフウ", "して口": "シテクチ", "北の方": "キタノホウ",
              "フき出そ": "フキダソ", "ぽん叩き": "ポンタタキ", "三つ": "ミッツ", "あれ位": "アレクライ", "療る": "ナオル",
              "とん叩き": "トンタタキ"},
    "hanasaki": {"花咲かじじい": "ハナサカジジイ", "おじいさんはいって": "オジイサンワイッテ"},
    "rousoku": {"一目": "ヒトメ", "海の面": "ウミノオモテ", "波の面": "ナミノオモテ", "憧がれ": "アコガレ", "手附け": "テヅケ",
                "魚やケダモノ": "サカナヤケダモノ", "有がたい": "アリガタイ", "と心で": "トココロデ", "処に捨": "トコロニ捨",
                "夫婦の処": "フウフノトコロ", "下すった": "クダスッタ", "独り波": "ヒトリナミ", "戸を叩": "トオタタ",
                "大あらし": "オオアラシ", "戸を叩く者": "トオタタクモノ", "魚や獣物": "サカナヤケダモノ"},
    "agni": {"一目": "ヒトメ", "御守り": "オマモリ", "間中": "アイダジュウ", "私": "ワタシ", "一時は往来": "イットキは往来",
             "五分前": "ゴフンマエ", "お前位": "オマエクライ", "御伺い": "オウカガイ", "外へ来": "ソトエ来", "皆火花": "ミナヒバナ",
             "浮き上らせて": "ウキアガラセテ", "この時部屋": "コノトキヘヤ", "御顔": "オカオ", "御力": "オチカラ", "一人戸の": "ヒトリトノ",
             "一挺の": "イッチョウノ", "オず怯ず": "オズオズ", "じっとしてはいられ": "ジットシテワイラレ", "戸はとうとう": "トワトウトウ"},
    "lamp": {"東坊": "トウボウ", "番頭": "バントウ", "腕木": "ウデギ", "今家": "イマイエ", "御世話": "オセワ", "牛車": "ウシグルマ",
             "サキヅナ曳": "サキヅナヒキ", "まるではやら": "マルデハヤラ", "しょうばいははやって": "ショウバイワハヤッテ",
             "少し金が": "スコシカネガ", "ランプはいらん": "ランプワイラン", "光は家": "ヒカリワイエ", "あまつて": "アマッテ",
             "春祭": "ハルマツリ", "捨犬": "ステイヌ", "古くせえ": "フルクセエ", "先綱曳": "サキヅナヒキ",
             "いそがしそうに通って": "イソガシソウニトオッテ", "ちえッ": "チェッ"},
    "yamaotoko": {"一ピキ": "イッピキ",
                  "陳": "チン", "ひのき林": "ヒノキバヤシ", "章魚": "タコ", "いちばん上": "イチバンウエ", "両脚": "リョウアシ",
                  "来なすった": "キナスッタ", "あまり声": "アマリコエ", "みんな水": "ミンナミズ", "はいったい": "ワイッタイ"},
    "suzume": {"中から目": "ナカカラメ"},
    "kachi": {"ナガしの下": "ナガシノシタ"},
    "hananoki": {"かしらはデシ": "カシラワデシ", "ははは": "ハハハ"},
    "yodaka": {"夜だか": "ヨダカ", "一ピキ": "イッピキ", "一ケン": "イッケン",
               "いい名": "イイナ", "する位": "スルクライ", "山焼け": "ヤマヤケ", "山やけ": "ヤマヤケ", "お日さん": "オヒサン",
               "照りと": "テリト", "ほど金": "ホドカネ"},
    "donguri": {"一きれ": "ヒトキレ", "一あし": "ヒトアシ", "額に": "ヒタイに", "一ショウ": "イッショウ",
                "いちばん上": "イチバンウエ", "まっ赤": "マッカ", "じゅう口": "ジュウクチ", "その数": "ソノカズ", "押しっこ": "オシッコ"},
    "yuki": {"一サラ": "ヒトサラ",
             "かん子": "カンコ", "四郎": "シロウ", "四つ": "ヨッツ", "向うで": "ムコウデ", "西風": "ニシカゼ",
             "笛の声": "フエノコエ", "居り": "オリ", "ネズミ位": "ネズミクライ", "手を叩き": "テオタタキ", "まっ赤": "マッカ",
             "日のひかり": "ヒノヒカリ", "下すった": "クダスッタ", "私共": "ワタシドモ", "偽": "ウソ", "鹿の子": "シカノコ"},
    "nezu": {"一こと": "ヒトコト",
             "四重の": "シジュウノ", "償": "マド"},
    "zoo": {"額を": "ヒタイを", "三あし": "ミアシ", "二あし": "フタアシ", "一ピキ": "イッピキ",
            "大そろしない音": "オオソロシナイオト",
            "大そろしない": "オオソロシナイ", "まっ赤": "マッカ", "二つつき": "フタツツキ", "ぼく水": "ボクミズ", "少うし": "スコウシ",
            "前にはなした": "マエニハナシタ", "向うの": "ムコウノ", "度々中": "タビタビナカ", "十パ": "ジュッパ", "八把": "ハッパ",
            "三把": "サンバ"},
    "nekoyaku": {"やつぱり": "やっぱり", "こはい": "こわい",
                 "イふの": "イウノ", "嫌はれ": "キラワレ", "控へ": "ヒカエ", "どつかり": "ドッカリ", "こんな風": "コンナフウ",
                 "はいれつ": "ハイレッ", "食ひ": "クイ", "云へ": "イエ", "だらう": "ダロウ", "はつ。": "ハッ。",
                 "応々": "オウオウ", "ヘツと": "ヘット", "ありがたう": "アリガトウ", "たうとう": "トウトウ", "でせう": "デショウ",
                 "たとへば": "タトエバ", "べんたう": "ベントウ", "襲はれ": "オソワレ", "するするつと": "スルスルット",
                 "がたつと": "ガタット", "こはれ": "コワレ", "アルミニユーム": "アルミニューム", "取らう": "トロウ", "あつち": "アッチ",
                 "こつち": "コッチ", "喰へ": "クエ", "押し込まう": "オシコモウ", "ジヤラ": "ジャラ", "なからう": "ナカロウ",
                 "笑ひ": "ワライ", "ち手が": "チテガ", "拾ひ": "ヒロイ", "やらう": "ヤロウ", "ひつくり": "ヒックリ",
                 "起き上っ": "オキアガッ", "かんしやく": "カンシャク", "くしやみ": "クシャミ", "いう風": "イウフウ",
                 "行ったらう": "イッタロウ", "北の方": "キタノホウ", "本たう": "ホントウ", "ごうごう風": "ゴウゴウカゼ",
                 "ガタツ": "ガタッ", "ピシヤ": "ピシャ", "アンモニアツク": "アンモニアック", "ヤツプ島": "ヤップトウ",
                 "こらへて": "コラエテ", "居り": "オリ", "ちらつと": "チラット", "一こと": "ヒトコト", "ならうと": "ナロウト",
                 "こらへる": "コラエル", "まちがひ": "マチガイ", "たゞ": "タダ", "氷河鼠": "ヒョウガネズミ"},
    "okami": {"はっはっは": "ハッハッハ",
              "巌": "イワ", "すべて山": "スベテヤマ", "すすきの中": "ススキノナカ", "より下": "ヨリシタ", "ムつ": "ムッツ",
              "ク人": "クニン", "九人": "クニン", "寒が": "サムガ", "みんな歌": "ミンナウタ", "呉ろ": "ケロ", "あっは": "アッハ",
              "北の方": "キタノホウ", "いたずら止め": "イタズラヤメ", "狼": "オイノ", "来お": "コオ", "ミつ": "ミッツ",
              "四人共": "ヨッタリトモ", "九疋共": "クヒキトモ"},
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
