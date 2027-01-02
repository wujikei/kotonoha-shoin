"""Build the browsable sense graph from Japanese WordNet 2.1 and JMdict.

The resulting index is checked in. To rebuild, put the release files listed
below under .work/research/ plus wordnet/LICENSE from nltk_data wordnet.zip
as pwn-LICENSE. Run scripts/verify-relations.py after generation.
"""
from collections import defaultdict
from pathlib import Path
import gzip
import hashlib
import json
import re
import sqlite3
import tarfile
import unicodedata
import zipfile

ROOT = Path(__file__).resolve().parents[1]
LIB = ROOT / 'public/lexicon'
WORK = ROOT / '.work/research'
OUT = ROOT / 'public/relations'
MANIFEST = ROOT / 'src/data/relations.json'
SHARDS, LEAVES = 127, 2048
TYPES = ('synonym', 'hypernym', 'hyponym', 'antonym', 'similar', 'mero_part', 'holo_part',
         'mero_member', 'holo_member', 'mero_substance', 'holo_substance', 'causes', 'is_caused_by',
         'entails', 'is_entailed_by', 'instance_hypernym', 'instance_hyponym')
JM = 'jmdict-eng-3.6.2+20261228215504.json.zip'
CHECKSUMS = {
    JM: '774e75019d483ae92bd1eb8b1065c33b862566bb12c7bc336fec05560dd3f4e4',
    'wnja-cygnet.db.gz': '1c9a5812e501d13af4f21852e87b7a81016db8ac56e8d11b41c31dcf6b7c5030',
    'wnja-2.1.tar.xz': 'e6f141db243a78c729f5ef29a0dd2bdf434087dae170ad49b01034f19d9ff584',
    'pwn-LICENSE': '7731175a77952e259390b496fab905e57118b8d19ad3a8383c67eee724ff443f',
}


def key(word):
    return ''.join(chr(ord(c)-96) if 'ァ' <= c <= 'ヶ' else c for c in unicodedata.normalize('NFKC', word.strip()))


def lemma(gloss):
    clean = re.sub(r'\([^()]*\)', '', gloss).strip().casefold().replace('_', ' ')
    return re.sub(r'^(?:to |an? |the )', '', clean).strip()


def lexicon():
    entries, by_word, by_pair = {}, defaultdict(set), defaultdict(set)
    for path in sorted(LIB.glob('words-*.json')):
        for form, rows in json.loads(path.read_bytes()).items():
            for row in rows:
                i, w, r = row[:3]
                head, reading = key(w), key(r)
                if i not in entries or form == reading and head != reading:
                    entries[i] = row[:5]
                if form == head:
                    by_pair[head, reading].add(i)
                by_word[form].add(i)
    common, refs, glosses = set(), {}, defaultdict(dict)
    with zipfile.ZipFile(WORK / JM) as archive, archive.open(archive.namelist()[0]) as stream:
        for line in stream:
            if not line.startswith(b'{"id"'):
                continue
            row = json.loads(line.rstrip()[:-1])
            i = row['id']
            if i not in entries:
                continue
            spellings = [k['text'] for k in row['kanji']]
            sounds = row['kana']
            if any(k['common'] for k in row['kanji'] + sounds):
                common.add(i)
            found = False
            primary = next((key(w) for w in spellings if i in by_word.get(key(w), ())), None)
            if not primary:
                sound = next((r['text'] for r in sounds if i in by_word.get(key(r['text']), ())), None)
                if sound:
                    entries[i][1:3] = [sound,sound]
            # Only index pairs that both exist locally and are admitted by the source.
            for sound in sounds:
                reading = key(sound['text'])
                if i not in by_word.get(reading, ()):
                    continue
                for word in spellings:
                    if '*' not in sound['appliesToKanji'] and word not in sound['appliesToKanji']:
                        continue
                    head = key(word)
                    if i in by_word.get(head, ()):
                        by_pair[head, reading].add(i)
                        if not found and head == primary:
                            found = True
                            entries[i][1:3] = [word,sound['text']]
            for n, sense in enumerate(row['sense']):
                for g in sense['gloss']:
                    plain = lemma(g['text'])
                    if plain:
                        glosses[i].setdefault(plain, n)
            links = [[item for sense in row['sense'] for item in sense[k]] for k in ('antonym','related')]
            if any(links):
                refs[i] = links
    def priority(i):
        level = entries[i][4]
        return (5-int(level[1:]) if level else 5 if i in common else 6, i)
    cross = {}
    for i, links in refs.items():
        result = [set(), set()]
        for targets, source in zip(result, links):
            for link in source:
                head = key(link[0])
                if len(link)>1 and isinstance(link[1], str):
                    ids = by_pair.get((head, key(link[1])), ())
                else:
                    ids = by_word.get(head, ())
                if len(ids) == 1:
                    other = next(iter(ids))
                    if other != i and other in entries:
                        targets.add(other)
        result[1].difference_update(result[0])
        if any(result):
            cross[i] = [sorted(group, key=priority) for group in result]
    print('lexicon, common, JMdict source entries:',len(entries),len(common),len(cross))
    return entries, by_pair, cross, priority, glosses


def wordnet(pairs, entries, priority, glosses):
    db = sqlite3.connect(':memory:')
    db.deserialize(gzip.decompress((WORK / 'wnja-cygnet.db.gz').read_bytes()))
    x = db.execute
    x('pragma query_only=ON')
    forms = defaultdict(list)
    for i, word in x("""select entry_rowid,form from forms join entries on entry_rowid=entries.rowid
                         where language_rowid=2 and rank <= 2 order by entry_rowid,rank"""):
        forms[i].append(key(word))
    matched = {}
    for i, group in forms.items():
        ids = set()
        for r in group[1:] or group:
            ids.update(pairs.get((group[0], r), ()))
        if len(ids) == 1:
            j = next(iter(ids))
            if j in entries:
                matched[i] = j
    definitions = dict(x('select synset_rowid,definition from definitions where language_rowid=2'))
    anchors = defaultdict(set)
    for syn, form in x("""select synset_rowid,form from senses s join entries e on s.entry_rowid=e.rowid
                          join forms f on f.entry_rowid=e.rowid where e.language_rowid=1 and f.rank=0"""):
        anchors[syn].add(lemma(form))
    members, senses = defaultdict(set), defaultdict(dict)
    for e, syn, rank in x('select entry_rowid,synset_rowid,sense_index from senses order by sense_index,entry_rowid,synset_rowid'):
        if syn not in definitions or e not in matched:
            continue
        i = matched[e]
        # A matching spelling alone can transfer an English homonym to the Japanese entry.
        overlap = anchors[syn] & glosses[i].keys()
        if not overlap:
            continue
        first = min(glosses[i][token] for token in overlap)
        members[syn].add(i)
        senses[i].setdefault(syn, (first,rank))
    neighbors = defaultdict(lambda:defaultdict(list))
    for a, b, rel in x("""select source_rowid,target_rowid,type from synset_relations
                         join relation_types on relation_types.rowid=type_rowid order by source_rowid,target_rowid"""):
        if rel in TYPES and a in members and b in members and a != b:
            neighbors[a][rel].append(b)
    db.close()
    print('words with Japanese glosses, synsets:', len(senses),len(members))
    groups = {}
    for syn, words in members.items():
        rows = [(0, [(i,syn) for i in sorted(words, key=priority)])]
        for rel in sorted(neighbors[syn], key=TYPES.index):
            related = []
            for other in neighbors[syn][rel]:
                choices = members[other] - words
                if choices:
                    related.append((min(choices,key=priority),other))
            if related:
                rows.append((TYPES.index(rel),sorted(related,key=lambda t: priority(t[0]))))
        groups[syn] = rows
    trails = {}
    for i, syns in senses.items():
        available = [s for s in sorted(syns,key=syns.get) if len(groups[s])>1 or len(members[s])>1]
        if available:
            trails[i] = available
    return definitions, groups, trails

def save(entries, cross, priority, definitions, groups, trails):
    ids = {i for rows in cross.values() for group in rows for i in group}
    ids.update(i for rows in groups.values() for _, group in rows for i,_ in group)
    ordered = sorted(ids,key=priority)
    ordinal = {i:n for n,i in enumerate(ordered)}
    shelf = [entries[i] for i in ordered]
    slots = {(i,s):j for i, syns in trails.items() for j,s in enumerate(syns,1)}
    if max(slots.values())>=100:
        raise ValueError('Enlarge target sense field')
    shards = [{} for _ in range(SHARDS)]
    links = 0
    for i in sorted(cross.keys() | trails.keys()):
        rows = [[ordinal[j] * 100 for j in group] for group in cross.get(i, ((),()))]
        links += sum(map(len,rows))
        for syn in trails.get(i,[]):
            sense = [definitions[syn]]
            for kind, targets in groups[syn]:
                neighbors = {}
                for j, target in targets:
                    if j != i:
                        neighbors.setdefault(j,ordinal[j] * 100 + slots.get((j, target),0))
                if neighbors:
                    sense.append([kind,*neighbors.values()])
                    links += len(neighbors)
            if len(sense)<2:
                raise ValueError(('empty',i,syn))
            rows.append(sense)
        shards[int(i) % SHARDS][i] = rows
    files = {}
    for start in range(0,len(shelf),LEAVES):
        files['terms-'+str(start//LEAVES)] = shelf[start:start+LEAVES]
    for n, shard in enumerate(shards):
        files['ways-'+str(n)] = shard
    total, raw = 0, 0
    revision = hashlib.sha256()
    for name, obj in files.items():
        blob = json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode('utf8')
        (OUT/(name+'.json')).write_bytes(blob)
        total += len(gzip.compress(blob, compresslevel=7))
        raw += len(blob)
        revision.update(blob)
    meta = dict(revision=revision.hexdigest()[:12], shards=SHARDS, block=LEAVES, heads=sum(map(len,shards)),
                senses=len(slots), links=links, targets=len(shelf), kinds=TYPES)
    MANIFEST.write_bytes((json.dumps(meta,ensure_ascii=False,indent=2)+'\n').encode('utf8'))
    print(meta,raw,total)


def notice():
    with tarfile.open(WORK/'wnja-2.1.tar.xz') as archive:
        jp = archive.extractfile('wnja/LICENSE').read().decode()
    text = """言の葉 · 书院 / 词树 · 义项与参照

以下声明只适用于本目录的数据，不是书院程序或原创课程的许可。
本站按词形与读音对照不同来源，另以两词典英文释义与词集的交集筛选日文义项，选取有日文释义的词集、代表词及部分关系，省略无法唯一对应的链接，重新排序和分片。
义项顺序为本站索引顺序，不是使用频率。词集近义不保证逐句互换；中文为整个词条的查阅提示，不是日文义项的译文。
No endorsement by the original authors or institutions is implied. Errors in the alignment are ours.

Japanese WordNet 2.1, Cygnet distribution
https://bond-lab.github.io/wnja/ · https://github.com/bond-lab/wnja/releases/tag/v2.1
Hitoshi Isahara, Francis Bond, Kiyotaka Uchimoto, Masao Utiyama and Kyoko Kanzaki.
Development of Japanese WordNet. In LREC-2008, Marrakech.
Princeton WordNet 3.0 https://wordnet.princeton.edu/
Christiane Fellbaum (Ed.) 1998. WordNet: An Electronic Lexical Database. MIT Press.
Open English WordNet 2025+ https://github.com/globalwordnet/english-wordnet
The Global WordNet Association, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
CILI 1.0 https://github.com/globalwordnet/cili · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Francis Bond, Piek Vossen, John McCrae and Christiane Fellbaum. 2016.
CILI: the Collaborative Interlingual Index. DOI: 10.18653/v1/2016.gwc-1.9

JMdict © Electronic Dictionary Research and Development Group https://www.edrdg.org/edrdg/licence.html
Cross-references and antonyms via https://github.com/scriptin/jmdict-simplified/releases/tag/3.6.2+20261228215504
Derived lexical data shared under CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/
中文释义、词形、分级见下方 Tomoshi 声明。保留各来源原有的权利和条件。

"""
    text += jp+'\n'+(WORK/'pwn-LICENSE').read_text('utf8')+'\n'+(LIB/'NOTICE.txt').read_text('utf8')
    (OUT/'NOTICE.txt').write_bytes(('\n'.join(s.rstrip() for s in text.splitlines()).rstrip()+'\n').encode('utf8'))


if __name__ == '__main__':
    for file, digest in CHECKSUMS.items():
        if hashlib.sha256((WORK/file).read_bytes()).hexdigest()!=digest:
            raise ValueError(file)
    OUT.mkdir(exist_ok=True)
    entries, pairs, cross, priority, glosses = lexicon()
    save(entries, cross, priority, *wordnet(pairs,entries,priority,glosses))
    notice()
