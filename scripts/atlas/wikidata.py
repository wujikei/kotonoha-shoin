"""Retrieve CC0 Wikidata statements for explicitly indexed municipalities."""
from sources import stash
from coordinates import save
from cities import municipal
import requests,time,json,sys,re
from collections import defaultdict


api='https://query.wikidata.org/sparql'
headers={'User-Agent':'KotonohaAtlas/1.0 (personal language education; local static geography) python-requests'}
path=stash/'records'
path.mkdir(exist_ok=True)

def fetch(file,q):
    if not file.exists():
        r=requests.get(api,params={'query':q,'format':'json'},headers=headers,timeout=85)
        if r.status_code==429:
            time.sleep(int(r.headers.get('Retry-After',60)))
            r=requests.get(api,params={'query':q,'format':'json'},headers=headers,timeout=85)
        if not r.ok:raise RuntimeError((r.status_code,r.text[:130]))
        raw=r.json()
        file.write_bytes(r.content)
        time.sleep(2.8)
    else:raw=json.loads(file.read_bytes())
    return [{k:v['value'].replace('http://www.wikidata.org/entity/','') for k,v in row.items()} for row in raw['results']['bindings']]

def all_cities():
    table=fetch(stash/'dantai.json','SELECT ?page ?code ?jp WHERE { ?page wdt:P429 ?code . OPTIONAL { ?page rdfs:label ?jp . FILTER(LANG(?jp)="ja") } }')
    valid={r['cid']:r['city'].split(' ')[-1] for r in municipal()}
    mapping={}
    for row in table:
        code=row['code'].replace('-','')[:5]
        if code in valid and valid[code]==row.get('jp'):mapping[row['page']]=code
    assert len(valid)==len(set(mapping.values()))
    return mapping

def about(ids):
    return '''SELECT ?item ?city ?jp ?note ?year ?weight WHERE {
VALUES ?city {'''+ids+'''}
?item wdt:P19 ?city; wdt:P31 wd:Q5; wikibase:sitelinks ?weight.
FILTER (?weight >= 3)
?item rdfs:label ?jp . FILTER(LANG(?jp)="ja")
OPTIONAL { ?item schema:description ?note. FILTER(LANG(?note)="ja") }
OPTIONAL { ?item wdt:P569 ?date . BIND(YEAR(?date) AS ?year) }
}'''

def fiction(ids):
    return '''SELECT DISTINCT ?item ?city ?jp ?note ?weight ?relation WHERE {
VALUES ?city {'''+ids+'''}
VALUES ?relation { wdt:P840 wdt:P915 }
?item ?relation ?city; wikibase:sitelinks ?weight.
?item rdfs:label ?jp . FILTER(LANG(?jp)="ja")
OPTIONAL { ?item schema:description ?note. FILTER(LANG(?note)="ja") }
FILTER(?weight>1)
}'''

classes={
    '美术馆':'207694 3844310 11606865 97662266 108860927 108861021 111889841',
    '博物馆':'33506 24699794 28737012 26944924 17052206 16735822 17431399 756102 614316 3329412 1602776 1662089 1575307 866133 19890860 5473425 67638959 7157526',
    '纪念馆':'105725005 11549301 2087181',
    '科学馆':'588140',
    '音乐厅':'1060829',
    '剧场':'57660343 24354 3469910 153562',
    '电影院':'41253',
    '图书馆':'7075 28564 856584 30935442',
}
venues={'Q'+k:category for category,nums in classes.items() for k in nums.split()}
def museums(ids):
    return '''SELECT DISTINCT ?item ?city ?jp ?note ?weight ?class WHERE {
VALUES ?city {'''+ids+'''}
VALUES ?class {'''+ ' '.join('wd:'+q for q in venues) +'''}
?item wdt:P131 ?city; wdt:P31 ?class;wikibase:sitelinks ?weight.
?item rdfs:label ?jp. FILTER(LANG(?jp)="ja")
OPTIONAL { ?item schema:description ?note. FILTER(LANG(?note)="ja") }
}'''

def rank(row):
    note=row.get('note','')
    culture=re.search('作家|画家|音楽|監督|文芸|著作|歌人|詩人|小説|漫画|俳人|作曲|落語|歌舞伎|工芸|デザイナー|美術|アニメ|文学|絵師|写真家|建築家|彫刻|演劇|脚本|書家|陶芸',note)
    popular=re.search('歌手|演奏|俳優|芸人|声優|アイドル|バンド|シンガー|ミュージシャン|フィギュア',note)
    factor=3.6 if culture else 1.5 if popular else 1 if note else .7
    return -int(row['weight'])*factor


def chunks(kind,prefix,items):
    fn={'people':about,'works':fiction,'studios':museums}[kind]
    target=path/f'{kind}-{prefix}.json'
    if target.exists():return json.loads(target.read_bytes())
    if len(items)>62:
        n=len(items)//2
        result=chunks(kind,prefix+'a',items[:n])+chunks(kind,prefix+'b',items[n:])
    else:
        ids=' '.join('wd:'+k for k in items)
        try:
            result=fetch(path/f'{kind}-{prefix}.wd',fn(ids))
        except (requests.RequestException,RuntimeError) as err:
            print('service error',prefix,len(items),str(err)[:60])
            if len(items)<=3 or '403' in str(err) or '429' in str(err):raise
            time.sleep(8)
            n=len(items)//2
            result=chunks(kind,prefix+'a',items[:n])+chunks(kind,prefix+'b',items[n:])
    target.write_text(json.dumps(result,ensure_ascii=False),'utf-8')
    return result

def prepare(kind,start,end):
    mapping=all_cities()
    for pid in range(start,end+1):
        prefix=f'{pid:02d}'
        ids=sorted(k for k,v in mapping.items() if v.startswith(prefix))
        rows=chunks(kind,prefix,ids)
        out=defaultdict(list)
        seen=set()
        for r in sorted(rows,key=rank):
            cid=mapping[r['city']]
            title=r['jp']
            key=(cid,r['item'],r.get('relation'))
            if not title or key in seen:continue
            seen.add(key)
            if kind=='people' and re.search('AV女優|AV男優|アダルト|ポルノ|AV監督',r.get('note','')):continue
            val=r.get('year','') if kind=='people' else ('取景' if r.get('relation','').endswith('P915') else '故事背景') if kind=='works' else venues[r['class']]
            out[cid].append([r['item'],title,r.get('note',''),val])
        print(kind,prefix,len(rows),len(out))
        save(f'ledger/{kind}/{prefix}.json',out)

if __name__=='__main__':
    prepare(sys.argv[1], *([int(x)for x in sys.argv[2:]] or [1,47]))
