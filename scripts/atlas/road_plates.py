"""Cache and verify the NDL manifests and their original-size, public-domain station prints."""
from pathlib import Path
from io import BytesIO
from PIL import Image
import hashlib,json,sys,time,requests

cache=Path('.work/atlas/edo')
folder=Path('public/atlas/prints')
session=requests.Session()
session.headers.update({'User-Agent':'KotonohaStudy/1.0 (Japanese study, public domain prints)'})
last=0
def fetch(url,interval):
    global last
    time.sleep(max(0,last+interval-time.monotonic()))
    last=time.monotonic()
    response=session.get(url,timeout=(18,80))
    if response.status_code==429:
        time.sleep(max(90,int(response.headers.get('retry-after','120'))))
        raise RuntimeError('server requested a pause')
    response.raise_for_status()
    return response.content

def manifest(pid):
    path=cache/f'ndl-{pid}.json'
    if not path.exists():
        raw=fetch(f'https://dl.ndl.go.jp/api/iiif/{pid}/manifest.json',2)
        assert json.loads(raw)['metadata']
        path.write_bytes(raw)
    return json.loads(path.read_bytes())

def metadata(data):
    return {item['label']:item['value']for item in data['metadata']}

def download(pid,data):
    fields=metadata(data)
    assert fields['Access Restrictions']=='PDM',pid
    target=folder/f'{pid}.jpg'
    canvases=data['sequences'][0]['canvases']
    assert len(canvases)==1
    entry=canvases[0]
    url=entry['images'][0]['resource']['@id']
    assert url.startswith(f'https://dl.ndl.go.jp/api/iiif/{pid}/')
    raw=target.read_bytes()if target.is_file()else fetch(url,6)
    with Image.open(BytesIO(raw))as image:
        assert image.format=='JPEG' and image.size==(entry['width'],entry['height'])
        image.load()
    if not target.exists():
        temp=cache/f'{pid}.part'
        temp.write_bytes(raw)
        temp.replace(target)
    return hashlib.sha256(raw).hexdigest()

if __name__=='__main__':
    folder.mkdir(exist_ok=True,parents=True)
    cache.mkdir(exist_ok=True,parents=True)
    command,start,end,*allowed=sys.argv[1:]
    summary={}
    for pid in range(int(start),int(end)+1):
        try:
            data=manifest(pid)
            fields=metadata(data)
            code=fields.get('Bibliographic ID')
            if command=='manifest':
                print(pid,code,data['label'],fields.get('Access Restrictions'),flush=True)
            elif command=='download' and code in allowed:
                summary[pid]=download(pid,data)
                if len(summary)%8==0:print(len(summary),'prints',pid,flush=True)
            else:
                print('outside selection',pid,str(code)[:55])
        except (OSError,KeyError,ValueError,requests.RequestException,AssertionError)as exc:
            print('failed',pid,str(exc)[:109],flush=True)
    if summary:
        (cache/f'check-{start}.json').write_text(json.dumps(summary,indent=2)+'\n')
    print('verified',len(summary),flush=True)
