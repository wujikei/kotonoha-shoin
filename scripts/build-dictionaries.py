"""Build the optional offline indexes from the open Tomoshi SQLite edition."""
from pathlib import Path
from collections import defaultdict
import hashlib
import json
import sqlite3
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / '.work/research'
DEST = ROOT / 'public/lexicon'
DEST.mkdir(exist_ok=True)
version = json.loads((WORK / 'tomoshi.json').read_bytes())['tag_name']
db = sqlite3.connect((WORK / 'tomoshi.db').as_uri() + '?mode=ro&immutable=1', uri=True)
db.execute('pragma cache_size=-128000')

def write(name, data):
    output = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
    (DEST / (name+'.json')).write_bytes(output)
    return hashlib.sha256(output).hexdigest()[:10]

def key(form):
    return ''.join(chr(ord(c)-96) if 'ァ' <= c <= 'ヶ' else c for c in unicodedata.normalize('NFKC', form))

def bucket(form):
    return (ord(form[0])*31 + (ord(form[1]) if len(form)>1 else 0)) % 512

levels = defaultdict(list)
words = defaultdict(lambda:defaultdict(list))
ranks = dict(db.execute('select entry_id,rank from freq_rank'))
jlpt = dict(db.execute('select entry_id,level from vocab_jlpt'))
hashes = []
notes = defaultdict(dict)
for id, data in db.execute('select entry_id, data from zh_variant_note'):
    v = json.loads(data)
    notes[id]['variant'] = [v['recommend'], [[item['form'],item['note']] for item in v['forms'][:4]]]
for id, data in db.execute('select entry_id, data from word_relations_analysis'):
    v = json.loads(data)
    notes[id]['related'] = [v['summary'], [[item['word'],item['reading'],item['note']] for item in v['items'][:4]]]
for id, data in db.execute('select entry_id, data from verb_pairs_note'):
    notes[id]['pair'] = [[i['vi_example'],i['vt_example'],i['note']] for i in json.loads(data)]
note_groups = defaultdict(dict)
for id, note in notes.items():
    note_groups[int(id) % 256][id] = note
for n in range(256):
    hashes.append(write(f'notes-{n}',note_groups[n]))

contrast = defaultdict(dict)
for cn, summary, items, pitfall in db.execute('select cn, summary, items, pitfall from cn_contrast'):
    detail = [[i['ja'],i['reading'],i['note'],i['register'],i.get('collocation','')] for i in json.loads(items)]
    contrast[bucket(cn) % 128][cn] = [summary,detail,pitfall]
for n in range(128):
    hashes.append(write(f'cn-{n}',contrast[n]))
hashes.append(write('cn', sorted(key for block in contrast.values() for key in block)))
compounds = defaultdict(list)
count = 0
for id, data, zh in db.execute('select e.id,e.data,z.data from entries e join zh_defs z on z.entry_id=e.id and z.locale="zh-CN"'):
    e = json.loads(data)
    senses = json.loads(zh)['senses']
    glosses = list(dict.fromkeys(g['text'] for s in senses.values() for g in s['glosses'] if g['text']))
    if not e['kana'] or not glosses:
        continue
    readings = [k for k in e['kana'] if not any('search-only' in info for info in k['info'])] or e['kana']
    kanji = e['kanji']
    main = kanji[0]['text'] if kanji else readings[0]['text']
    kana = next((r['text'] for r in readings if not r['restricted_to'] or main in r['restricted_to']), readings[0]['text'])
    level = jlpt.get(id, '')
    gloss = '；'.join(glosses[:4])
    item = [id,main,kana,gloss,level]
    if level:
        levels[level].append(item)
    if kanji and 2 <= len(main) <= 8:
        for c in set(main):
            if '\u3400' <= c <= '\u9fff':
                compounds[c].append(item)
    seen = set()
    for form in [*kanji, *readings]:
        label = form['text']
        term = key(label)
        if term in seen or not term:
            continue
        seen.add(term)
        reading = next((r['text'] for r in readings if not r['restricted_to'] or label in r['restricted_to']), kana) if form in kanji else label
        words[bucket(term)][term].append([id,label if form in kanji else main,reading,gloss,level, int(id in notes)])
    count += 1

def order(a):
    return ranks.get(a[0], 200000 if a[4] else 300000)

for n in range(512):
    for arr in words[n].values():
        arr.sort(key=order)
    hashes.append(write(f'words-{n}', words[n]))
for level, items in levels.items():
    items.sort(key=order)
    hashes.append(write('deck-'+level,items))

chars = defaultdict(dict)
paths = defaultdict(dict)
grades = defaultdict(list)
readings = {}
for c, data, zh in db.execute('select k.literal,k.data,z.zho from kanji k join kanji_gloss z using(literal)'):
    info = json.loads(data)
    if not c or not info['stroke_count']:
        continue
    level = info['jlpt'] or '其他'
    common = sorted(compounds[c],key=lambda w: (-int(w[4][1]) if w[4] else 0, order(w)))[:4]
    gloss = '；'.join(json.loads(zh))
    chars[ord(c)%128][c] = [info['on'], info['kun'], gloss, info['stroke_count'],level,common]
    readings[c] = key(' '.join([*info['on'], *info['kun'], gloss])).replace('.','')
    grades[level].append(c)
for c, commands in db.execute('select literal,paths from kanji_strokes'):
    if c in chars[ord(c)%128]:
        paths[ord(c)%128][c]=json.loads(commands)
for n in range(128):
    hashes.append(write(f'chars-{n}', chars[n]))
    hashes.append(write(f'pen-{n}',paths[n]))
hashes.append(write('grades',{k:''.join(v) for k,v in grades.items()}))
hashes.append(write('readings',readings))
stats = {
    'version':version,
    'revision':hashlib.sha256(''.join(hashes).encode()).hexdigest()[:10],
    'words':count,
    'notes':len(notes),
    'contrast':sum(len(v) for v in contrast.values()),
    'kanji':sum(len(v) for v in chars.values()),
    'strokes':sum(len(v) for v in paths.values()),
    'levels':{k:len(v) for k,v in sorted(levels.items())}
}
(ROOT / 'src/data/lexicon.json').write_text(json.dumps(stats,indent=2)+'\n', encoding='utf8')
print(stats)

credits = f"""言の葉 · 书院 / 日中词典与笔顺数据
开放数据来源 https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/{version}
本站对词头及其异表记、读音、前四条不重复中文义项、汉字信息、分级、用法辨析、搭配和笔顺进行提取、规整与分片，不含第三方例句。
词典衍生数据 CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/
KanjiVG 笔顺（含 src/data/kanaData.ts 的假名路径） CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/
分级为社区估计。中文释义含机器辅助翻译，作为阅读参考。无合作或背书关系。

"""
for table,licence,attribution in db.execute("select table_name,license,attribution from table_licenses where table_name in ('entries','forms','zh_defs','kanji','kanji_gloss','freq_rank','vocab_jlpt','kanji_strokes','cn_contrast','zh_variant_note','word_relations_analysis','verb_pairs_note')"):
    credits += f'{table}: {attribution} ({licence})\n'
for filename in ['tomoshi-NOTICE.md','tomoshi-LICENSE.md']:
    credits += '\n' + (WORK/filename).read_text('utf8')
(DEST / 'NOTICE.txt').write_text(credits,encoding='utf8')
