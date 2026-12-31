"""Download complete PDM volumes, without modifying the images returned by NDL IIIF."""
from pathlib import Path
from io import BytesIO
import hashlib, json, sys, time
import requests
from PIL import Image

root=Path(__file__).resolve().parents[1]
cache=root/'.work/research'
volumes={
    'e-momotaro':(1919516,1884,9), 'e-kintaro':(1919498,1885,8), 'e-hanasaki':(1919556,1886,10),
    'e-suzume':(1919644,1888,8), 'e-urashima':(1168093,1899,16),
    'e-kitsune':(1919616,1887,8), 'e-neko':(1919653,1888,8),
    'bunsho':(1235974,1934,160)
}

def manifest(name):
    pid,year,n=volumes[name]
    path=cache/('manifest.json' if name=='bunsho' else f'ndl-{pid}.json')
    if not path.exists():
        response=requests.get(f'https://dl.ndl.go.jp/api/iiif/{pid}/manifest.json',timeout=35)
        response.raise_for_status()
        path.write_bytes(response.content)
    data=json.loads(path.read_bytes())
    fields={m['label']:m['value'] for m in data['metadata']}
    images=data['sequences'][0]['canvases']
    assert fields['Access Restrictions']=='PDM' and len(images)==n
    assert len(set((p['width'],p['height']) for p in images))==1
    for i,row in enumerate(images,1):
        assert row['label']==str(i)
        assert row['images'][0]['resource']['@id'].startswith(f'https://dl.ndl.go.jp/api/iiif/{pid}/')
    return data,fields,images

def fetch(names, verify=False):
    cache.mkdir(exist_ok=True,parents=True)
    session=requests.Session()
    session.headers.update({'User-Agent':'KotonohaStudy/1.0 (public-domain facsimiles for offline reading)'})
    last=0
    for name in names:
        raw,fields,images=manifest(name)
        print(name,raw['label'],len(images),flush=True)
        directory=root/'public/facsimile'/name
        directory.mkdir(parents=True,exist_ok=True)
        checks={}
        for n,row in enumerate(images,1):
            file=directory/f'{n:03}.jpg'
            key=cache/f'ndl-{name}-{n}.jpg'
            url=row['images'][0]['resource']['@id']
            for trial in range(3):
                try:
                    if file.exists() or verify:
                        data=file.read_bytes()
                    else:
                        time.sleep(max(0,last+6-time.monotonic()))
                        last=time.monotonic()
                        response=session.get(url,timeout=80)
                        response.raise_for_status()
                        data=response.content
                    with Image.open(BytesIO(data)) as image:
                        assert image.format=='JPEG'
                        assert image.size==(row['width'],row['height'])
                        image.load()
                    if not file.exists():
                        key.write_bytes(data)
                        key.replace(file)
                    checks[file.name]=hashlib.sha256(data).hexdigest()
                    break
                except (OSError,requests.RequestException,AssertionError) as e:
                    if verify or trial==2 or file.exists():raise
                    print(n,'retry',str(e)[:80],flush=True)
                    time.sleep(30*(trial+1))
        assert len(set(checks.values()))==len(images)
        record=cache/('facsimile-checks.json' if name=='bunsho' else name+'-checks.json')
        if record.exists():assert json.loads(record.read_bytes())==checks
        else:record.write_text(json.dumps(checks,indent=2),'utf-8')
        print('Verified',name,len(checks),'original images',flush=True)

if __name__=='__main__':
    requested=[s for s in sys.argv[1:] if s in volumes]
    fetch(requested or volumes,'--verify' in sys.argv)
