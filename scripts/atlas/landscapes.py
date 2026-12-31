"""Locate independently licensed municipal photos; never invent a camera position from a city label."""
import re,sys,json,time,requests
from urllib.parse import unquote
from pathlib import Path
from collections import defaultdict,Counter
from lxml import html
from sources import stash
from coordinates import save,out
from wikidata import all_cities,fetch,headers
from PIL import Image
import shutil,hashlib

api='https://commons.wikimedia.org/w/api.php'
space=stash/'commons'
space.mkdir(exist_ok=True)
agent={'User-Agent':'KotonohaAtlas/1.1 (local noncommercial Japanese geography study; open image credits; contact: on machine administrator) python-requests'}
def mapping():
    ids=all_cities()
    values=defaultdict(list)
    for i in range(0,48,5):
        qs=' '.join('wd:'+q for q,n in ids.items()if i<int(n[:2])<=i+5)
        rows=fetch(space/('images-'+str(i)+'.wd'),'SELECT ?city ?img WHERE { VALUES ?city { '+qs+' } ?city wdt:P18 ?img. }')
        for r in rows:
            k=ids[r['city']]
            name=unquote(r['img'].split('/Special:FilePath/')[-1])
            if name.lower().endswith(('.jpg','.jpeg','.png','.webp')):values[k].append(name)
    return values

def request(q):
    for i in range(4):
        try:
            r=requests.get(api,params=q,headers=agent,timeout=48)
            if r.status_code==429:
                time.sleep(int(r.headers.get('retry-after','90')))
                continue
            if not r.ok:
                print(r.status_code, r.reason)
                if r.status_code in (403,414):r.raise_for_status()
            response=r.json()
            if 'query' in response:
                time.sleep(4.3)
                return response
        except (requests.RequestException,ValueError) as exc:print(str(exc)[:45])
        time.sleep(8*(i+1))
    raise RuntimeError('metadata batch unavailable')

def describe(names):
    directory=space/'info'
    directory.mkdir(exist_ok=True)
    names=sorted(set(names))
    for j in range(0,len(names),12):
        group=names[j:j+12]
        title='|'.join('File:'+x for x in group)
        target=directory/(hashlib.sha256(title.encode()).hexdigest()[:15]+'.json')
        if target.exists():continue
        query={'action':'query','titles':title,'prop':'imageinfo','iiprop':'url|size|mime|extmetadata','redirects':1,
         'iiextmetadatafilter':'LicenseShortName|LicenseUrl|Artist|Attribution|Credit|Restrictions|Copyrighted|UsageTerms|AttributionRequired','format':'json','maxlag':5}
        reply=request(query)
        target.write_text(json.dumps(reply['query'],ensure_ascii=False),'utf8')
        if j%120==0:print('described',j+len(group),'of',len(names),flush=True)

if __name__=='__main__':
    cities=mapping()
    print('municipal photos',len(cities),'places',sum(map(len,cities.values())),'records',flush=True)
    if 'metadata'in sys.argv:describe([s for v in cities.values()for s in v])
