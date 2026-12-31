"""Keep transcribed kana separate from modern readings corroborated by a second record."""
from coordinates import stash,json,out,save
from wikidata import fetch
from collections import defaultdict
from zipfile import ZipFile

def district_readings():
    values=defaultdict(set)
    with ZipFile(stash/'jmnedict.zip') as f:
        for line in f.open(f.namelist()[0]):
            if b'\xe9\x83\xa1"' not in line or 'ぐん'.encode()not in line or not line.startswith(b'{"id"'):continue
            el=json.loads(line.rstrip(b'\r\n,'))
            for word in el['kanji']:
                title=word['text']
                if not title.endswith('郡'):continue
                for reading in el['kana']:
                    text=reading['text']
                    if not text.endswith('ぐん'):continue
                    if '*'in reading['appliesToKanji'] or title in reading['appliesToKanji']:values[title[:-1]].add(text[:-2])
    wd=fetch(stash/'gun.wd','''SELECT DISTINCT ?item ?name ?kana WHERE {
?item wdt:P17 wd:Q17; wdt:P1814 ?kana; rdfs:label ?name.
FILTER(LANG(?name)="ja" && STRENDS(STR(?name),"郡"))}''')
    for r in wd:
        if r['kana'].endswith('ぐん'):values[r['name'][:-1]].add(r['kana'][:-2])
    return values

def spoken(names):
    candidates=district_readings()
    corrections={'膽振':'いぶり','後志':'しりべし','天塩':'てしお','愛宕':'おたぎ','葛野':'かどの'}
    labels={}
    todo=[]
    for key,v in names.items():
        name,raw=v[:2]
        sound=corrections.get(name,raw if key.startswith('K')else '')
        forms=candidates[name]
        if not sound and raw in forms:sound=raw
        if not sound:todo.append([key,name,raw,'・'.join(sorted(forms))])
        labels[key]=[name,raw,sound]
    print('corroborated',len(labels)-len(todo),'uncertain',len(todo))
    (stash/'district-review.txt').write_text('\n'.join(' '.join(t)for t in todo),'utf8')
    return labels

if __name__=='__main__':
    index=json.loads((out/'period/kuni/index.json').read_bytes())
    index['names']=spoken(index['names'])
    save('period/kuni/index.json',index)
