"""Check every printed branch, word reference and addressable Japanese sense."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import unicodedata

root = Path(__file__).resolve().parents[1]
meta = json.loads((root/'src/data/relations.json').read_bytes())
dest = root/'public/relations'
revision = hashlib.sha256()


def index(name):
    blob = (dest/(name+'.json')).read_bytes()
    revision.update(blob)
    return json.loads(blob)


def key(word):
    return ''.join(chr(ord(c)-96) if 'ァ' <= c <= 'ヶ' else c for c in unicodedata.normalize('NFKC', word.strip()))


entries = set()
forms = set()
for file in (root/'public/lexicon').glob('words-*.json'):
    for term, rows in json.loads(file.read_bytes()).items():
        for i, *_ in rows:
            entries.add(i)
            forms.add((i,term))
terms = []
for start in range(0,meta['targets'],meta['block']):
    assert len(terms)==start
    terms.extend(index('terms-'+str(start//meta['block'])))
assert len(terms)==meta['targets']==len({r[0] for r in terms})
for i,w,r,gloss,level in terms:
    assert w and r and gloss and (i,key(w)) in forms and (i,key(r)) in forms, (i,w,r)
book = {}
for n in range(meta['shards']):
    sheet = index('ways-'+str(n))
    for i, row in sheet.items():
        assert int(i)%meta['shards']==n and i in entries and any(row)
    book.update(sheet)
assert len(list(dest.glob('*.json')))==meta['shards']+(len(terms)+meta['block']-1)//meta['block']
assert revision.hexdigest()[:12]==meta['revision']
assert len(book)==meta['heads']
assert sum(len(row)-2 for row in book.values())==meta['senses']

counts = Counter()
for i,(opposites,see,*senses) in book.items():
    assert not set(opposites).intersection(see)
    groups = [[-2,*opposites],[-1,*see]]
    for description,*paths in senses:
        assert description.strip() and paths
        assert len(paths)==len({p[0] for p in paths})
        assert all(0<=p[0]<len(meta['kinds']) and len(p)>1 for p in paths)
        groups.extend(paths)
    for kind,*tokens in groups:
        assert len(tokens)==len(set(tokens))
        counts[kind]+=len(tokens)
        for token in tokens:
            assert 0<=token<100*len(terms)
            j = terms[token//100][0]
            slot = token%100
            assert j!=i
            if slot:
                assert kind>=0 and j in book and slot<=len(book[j])-2, (i,j,slot)
                if kind==0:
                    assert any(s[0]==book[j][slot+1][0] for s in senses), (i,j,slot)
assert counts.total()==meta['links']
assert not (set(range(-2,len(meta['kinds'])))-counts.keys())
print('OK',len(book),'heads',meta['senses'],'addressable senses',counts.total(),'targets, including',
      counts[-2],'opposites and',counts[-1],'references')
