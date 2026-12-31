"""Pin the regional road and public-landmark source to one verifiable Geofabrik snapshot."""
import requests,time,sys,hashlib,re
from sources import stash
from wikidata import headers

date='261229'
folder=stash/'osm'
folder.mkdir(exist_ok=True)
source=folder/('japan-'+date+'.osm.pbf')
base='https://download.geofabrik.de/asia/japan/'
url=base+source.name

def download():
    checksum=source.with_suffix('.pbf.md5')
    tmp=source.with_suffix('.partial')
    size=None
    for k in range(16):
        try:
            if not checksum.exists():
                r=requests.get(url+'.md5',headers=headers,timeout=25)
                r.raise_for_status()
                assert re.fullmatch('[0-9a-f]{32}',r.text.split()[0])
                checksum.write_bytes(r.content)
            if source.exists():break
            pos=tmp.stat().st_size if tmp.exists()else 0
            meta={**headers,'Accept-Encoding':'identity','Range':f'bytes={pos}-'}
            with requests.get(url,headers=meta,stream=True,timeout=(25,95))as r:
                if r.status_code==429:
                    time.sleep(max(45,int(r.headers.get('Retry-After',75))))
                    continue
                r.raise_for_status()
                if r.status_code==206:
                    assert r.headers['Content-Range'].startswith('bytes '+str(pos)+'-')
                    size=int(r.headers['Content-Range'].rsplit('/',1)[1])
                else:
                    pos=0
                    size=int(r.headers['Content-Length'])
                print('fetch',url,pos,size,flush=True)
                with tmp.open('ab'if pos else 'wb')as f:
                    tick=pos//(64*1024**2)
                    for chunk in r.iter_content(256*1024):
                        f.write(chunk)
                        if f.tell()//(64*1024**2)>tick:
                            tick+=1
                            print(round(f.tell()*100/size,1),'%',flush=True)
                if tmp.stat().st_size==size:break
        except requests.RequestException as error:
            print(str(error)[:100],flush=True)
            time.sleep(min(8+3*k,30))
    path=source if source.exists()else tmp
    with path.open('rb')as f:
        if hashlib.file_digest(f,'md5').hexdigest()!=checksum.read_text().split()[0]:raise ValueError('MD5 mismatch')
    if path!=source:path.replace(source)
    print('verified',source.name,source.stat().st_size)

if __name__=='__main__':download()
