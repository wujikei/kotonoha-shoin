"""Extract unambiguous station-name readings. The resulting table is CC BY-SA 4.0 (EDRDG)."""
from collections import defaultdict
import json,unicodedata,re,math,sys
from zipfile import ZipFile
from pathlib import Path
from collections import Counter
from sources import stash
from coordinates import out,save

kana=str.maketrans({i:i-96 for i in range(12449,12535)})
def hiragana(s):return unicodedata.normalize('NFKC',s).translate(kana).replace('・','').replace(' ','')

def clean(s):return unicodedata.normalize('NFKC',s).replace('ケ','ヶ').replace(' ','')
def build():
    readings=defaultdict(set)
    with ZipFile(stash/'jmnedict.zip') as f:
        for line in f.open(f.namelist()[0]):
            if b'"station"' not in line or not line.startswith(b'{"id"'):continue
            entry=json.loads(line.rstrip(b',\r\n'))
            for k in entry['kanji']:
                word=k['text']
                if not word.endswith('駅'):continue
                for v in entry['kana']:
                    if not v['text'].endswith('えき'):continue
                    if not ('*' in v['appliesToKanji'] or word in v['appliesToKanji']):continue
                    readings[clean(word[:-1])].add(v['text'][:-2])
    key={name:next(iter(entries)) for name,entries in readings.items() if len(entries)==1}
    table={}
    for p in (out/'stations').glob('*.json'):
        for r in json.loads(p.read_bytes()):
            name=r[1]
            if clean(name) in key:table[name]=key[clean(name)]
    print('JMnedict railway:',len(readings),'unique:',len(key),'found:',len(table))
    save('station-readings.json',table)

def rail_data():
    from wikidata import fetch
    q='''SELECT ?item ?point ?name ?kana WHERE { ?item wdt:P17 wd:Q17; wdt:P625 ?point; wdt:P1814 ?kana; rdfs:label ?name . FILTER(LANG(?name)="ja"&&STRENDS(STR(?name),"駅")) }'''
    w=fetch(stash/'wd-rail-kana.wd',q)
    extras='''SELECT ?item ?point ?name ?kana ?article WHERE { ?item wdt:P17 wd:Q17; wdt:P625 ?point; rdfs:label ?name . FILTER(LANG(?name)="ja"&&(STRENDS(STR(?name),"駅")||STRENDS(STR(?name),"停留場")||STRENDS(STR(?name),"電停"))) ?article schema:about ?item;schema:isPartOf <https://ja.wikipedia.org/>. OPTIONAL{?item wdt:P1814 ?kana} }'''
    w.extend(fetch(stash/'station-articles.wd',extras))
    index=defaultdict(list)
    for r in w:
        title=clean(re.sub(r'(停留場|電停|駅)$','',r['name']))
        phon=hiragana(r.get('kana',''))
        phon=re.sub('(ていりゅうじょう|でんてい|えき)$','',phon)
        if phon.endswith('え')and '駅'in r['name']and len(phon)>5:continue
        if not re.fullmatch('[ぁ-ゖー]+',phon):continue
        if not r['point'].startswith('Point('):continue
        x,y=map(float,re.search(r'Point\(([\d.]+) ([\d.]+)\)',r['point']).groups())
        index[title].append((x,y,phon,r['item']))
    return index

def resolve():
    index=rail_data()
    readings=json.loads((out/'station-readings.json').read_bytes())
    names=json.loads((stash/'rail-audit/match.json').read_bytes())
    records=json.loads((stash/'rail-audit/records.json').read_bytes())
    manual={}
    for line in Path('content/rail-readings.tsv').read_text('utf8').splitlines():
        code,name,yomi,url=line.split('\t')
        manual[int(code)]=(name,yomi,url)
    by_station={}
    types=Counter()
    groups=defaultdict(list)
    for f in sorted((out/'stations').glob('??.json')):
        rows=json.loads(f.read_bytes())
        refs={}
        for r in rows:
            key,name=r[:2]
            code=int(key[1:7])
            base=hiragana(readings.get(name,''))
            nearby=sorted((math.hypot((x-r[2])*math.cos(math.radians(y)),y-r[3])*111.195,k,q) for x,y,k,q in index[clean(name)])
            nearby=[c for c in nearby if c[0]<.75]
            wd=nearby[0][1] if len({k for _,k,_ in nearby})==1 else ''
            articles=[records[t] for t in names.get(key,[[]])[-1] if records[t][2]]
            wiki=articles[0][2] if len({a[2]for a in articles})==1 else ''
            # A redirect from an adjacent tram stop often leads to the main railway station.
            if code in manual:
                title,value,ref=manual.pop(code)
                assert name==title,(key,name,title)
            elif wd and (wd==base or base!=wiki or not wiki):
                value,ref=wd,nearby[0][2]
            elif base and code not in (270,260):
                value,ref=base,'JM'
            elif wiki:
                value,ref=wiki,'W'+articles[0][1]
            else:raise ValueError((key,name,base,wd,wiki))
            assert re.fullmatch('[ぁ-ゖー]+',value),(name,value)
            types[ref[0]]+=1
            refs[key]=ref
            by_station[key]=value
            r[6]=value
            groups[name].append([key,r[4],value,r[7],r[2],r[3]])
        if 'save'in sys.argv:
            save('stations/'+f.name,rows)
            save('railnotes/'+f.name,refs)
    assert not manual,manual
    print('resolved',len(by_station),types)
    if 'save'in sys.argv:
        overview=json.loads((out/'overview/stations.json').read_bytes())
        for r in overview:r[6]=by_station[r[0]]
        save('overview/stations.json',overview)
        pairs={name:stations for name,stations in groups.items() if len(set(x[2]for x in stations))>1}
        print('variants',len(pairs),sum(map(len,pairs.values())))
        save('rail-variants.json',pairs)

if __name__=='__main__':
    if 'dictionary'in sys.argv:build()
    else:resolve()
