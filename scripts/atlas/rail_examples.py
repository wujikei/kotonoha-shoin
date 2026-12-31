"""Compare noisy readings to Japanese article-head readings. Store only title, page, revision and name facts."""
from landscapes import space,agent
from wikidata import fetch
from station_names import clean,rail_data,hiragana
from coordinates import out,stash,json
from collections import defaultdict
from urllib.parse import unquote
from pathlib import Path
import re,math,requests,time,sys

folder=stash/'rail-audit'
folder.mkdir(exist_ok=True)
def matches():
    titles=defaultdict(list)
    w=fetch(stash/'station-articles.wd','')
    for r in w:
        if not r['point'].startswith('Point('):continue
        x,y=map(float,re.search(r'Point\(([\d.]+) ([\d.]+)\)',r['point']).groups())
        name=unquote(r['article'].split('/wiki/')[-1]).replace('_',' ')
        for field in {name.split(' (')[0],r['name']}:
            key=clean(re.sub(r'(停留場|電停|駅)$','',field))
            titles[key].append((x,y,name))
    index=rail_data()
    readings=json.loads((out/'station-readings.json').read_bytes())
    work={}
    for f in sorted((out/'stations').glob('??.json')):
        for r in json.loads(f.read_bytes()):
            name=r[1]
            target=clean(name)
            def nearby(x,y):return math.hypot((x-r[2])*math.cos(math.radians(y)),y-r[3])*111.195
            catalog=sorted((nearby(x,y),k,q)for x,y,k,q in index[target] if nearby(x,y)<.75)
            wd=catalog[0][1] if len(set(x[1]for x in catalog))==1 else ''
            jmd=hiragana(readings.get(name,''))
            if jmd and jmd==wd:continue
            pages=sorted({(round(nearby(x,y),3),title) for x,y,title in titles[target] if nearby(x,y)<.85})
            if len(pages)>1 and pages[1][0]>.25:pages=pages[:1]
            work[r[0]]=[r[1],r[4],r[5],wd,jmd,[x[1]for x in pages]]
    print(len(work),'review candidates;',sum(bool(r[-1])for r in work.values()),'with coordinates')
    (folder/'match.json').write_text(json.dumps(work,ensure_ascii=False),'utf8')
    return work

def read(titles):
    args={'action':'query','format':'json','titles':'|'.join(titles),'redirects':1,'prop':'extracts|info',
          'exintro':1,'exlimit':'max','explaintext':1,'exchars':100,'maxlag':5}
    for n in range(5):
        try:
            r=requests.get('https://ja.wikipedia.org/w/api.php',params=args,headers=agent,timeout=42)
            if r.status_code==429:
                delay=max(70,int(r.headers.get('Retry-After','75')))
                print('rate interval',delay,flush=True)
                time.sleep(delay)
                continue
            if not r.ok:
                time.sleep(10+n*10)
                continue
            values=r.json()
            if not 'query'in values:
                time.sleep(15)
                continue
            data=values['query']
            found={}
            for doc in data['pages'].values():
                raw=doc.get('extract','')
                name=re.search(r'^.{1,45}?[（(]([ァ-ヶぁ-ゖー 　・]+?)(?:えき|ていりゅうじょう|でんてい)(?:[)）、,、 ]|$)',raw)
                cleanname=hiragana(name[1]) if name else ''
                found[doc['title']]=[str(doc.get('pageid','')),str(doc.get('lastrevid','')),cleanname]
            for red in reversed(data.get('redirects',[])+data.get('normalized',[])):
                if red['to']in found:found[red['from']]=found[red['to']]
            return found
        except requests.RequestException as ex:
            print(type(ex),flush=True)
            time.sleep(8)
    raise RuntimeError('batch unavailable')

def access():
    work=json.loads((folder/'match.json').read_bytes())
    query=sorted(set(k for v in work.values()for k in v[-1]))
    path=folder/'records.json'
    results=json.loads(path.read_bytes()) if path.exists() else {}
    query=[key for key in query if key not in results]
    query.sort(key=lambda k:next((0 if not v[3] and not v[4] or v[3]and v[4] else 1 for v in work.values()if k in v[-1]),1))
    print('checking',len(query),'station names',flush=True)
    for start in range(0,len(query),12):
        names=query[start:start+12]
        found=read(names)
        results.update(found)
        path.write_text(json.dumps(results,ensure_ascii=False),'utf8')
        if start%120==0:print(start,len(found),sum(bool(x[2])for x in results.values()),flush=True)
        time.sleep(4.4)

if __name__=='__main__':
    if 'match'in sys.argv:matches()
    if 'verify'in sys.argv:access()
