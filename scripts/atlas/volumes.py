"""Download and verify the two published Japanese multistream files for offline indexing."""
import hashlib, time, sys, json
import requests
from sources import stash
from wikidata import headers,fetch,all_cities

host='https://dumps.wikimedia.org'
date='20261201'
label=f'jawiki-{date}-pages-articles-multistream'
folder=stash/'wikipedia'
folder.mkdir(exist_ok=True)
source=folder/(label+'.xml.bz2')
index=folder/(label+'-index.txt.bz2')

def request_file(path,record):
    temp=path.with_suffix('.part')
    url=host+record['url']
    size=record['size']
    if path.exists() and path.stat().st_size==size:return
    for t in range(15):
        offset=temp.stat().st_size if temp.exists()else 0
        if offset==size:break
        print('resuming'if offset else 'fetching',path.name,offset,size,flush=True)
        try:
            options={**headers,'Accept-Encoding':'identity'}
            if offset:options['Range']=f'bytes={offset}-'
            with requests.get(url,headers=options,stream=True,timeout=(25,110)) as r:
                if r.status_code==429:
                    time.sleep(max(60,int(r.headers.get('Retry-After',90))))
                    continue
                r.raise_for_status()
                if r.status_code==206:
                    assert r.headers['Content-Range'].startswith(f'bytes {offset}-')
                else:offset=0
                with temp.open('ab' if offset else 'wb') as f:
                    tick=offset//(128*1024**2)
                    for chunk in r.iter_content(1024*256):
                        f.write(chunk)
                        if f.tell()//(128*1024**2)>tick:
                            tick+=1
                            print(round(f.tell()*100/size,1),'%',flush=True)
            if temp.stat().st_size==size:break
        except requests.RequestException as err:
            print(str(err)[:120],flush=True)
            time.sleep(min(t*3+3,35))
    if not temp.exists() or temp.stat().st_size!=size:raise RuntimeError('download incomplete')
    with temp.open('rb')as f:
        if hashlib.file_digest(f,'sha1').hexdigest()!=record['sha1']:raise ValueError('hash mismatch')
    temp.replace(path)
    print('verified',path.name,flush=True)

def titles():
    names=fetch(folder/'titles.wd','''SELECT ?entity ?slug WHERE {
        ?entity wdt:P429 ?municipality .
        ?article schema:about ?entity; schema:isPartOf <https://ja.wikipedia.org/>;schema:name ?slug.
    }''')
    ids=all_cities()
    match={r['slug']:ids[r['entity']] for r in names if r['entity']in ids}
    assert len(match)==len(ids),set(ids.values())-set(match.values())
    return match

if __name__=='__main__':
    if 'titles'in sys.argv:print(len(titles()),'city pages')
    else:
        manifest=stash/'jawiki-dump.json'
        if not manifest.exists():
            r=requests.get(host+'/jawiki/'+date+'/dumpstatus.json',headers=headers,timeout=30)
            r.raise_for_status()
            manifest.write_bytes(r.content)
        info=json.loads(manifest.read_bytes())['jobs']['articlesmultistreamdumprecombine']['files']
        for path in (index,source):request_file(path,info[path.name])
