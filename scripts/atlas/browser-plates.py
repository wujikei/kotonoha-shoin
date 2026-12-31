"""Save unmodified public-domain and openly licensed files from photo_index.py using the local browser."""
import json,time,sys
from pathlib import Path
from playwright.sync_api import sync_playwright, Error

root=Path('.work/atlas')
queue=root/'commons/curated.json'
if not queue.exists():queue=root/'photo-queue.json'
files=json.loads(queue.read_bytes())
directory=root/'commons/source'
directory.mkdir(exist_ok=True)
reject=Path(__file__).with_name('omit-plates.txt')
skip=set(reject.read_text('utf8').split()) if reject.exists() else set()
progress=directory.parent/'downloads.tsv'

def tab(browser):
    page=browser.new_page()
    session=page.context.new_cdp_session(page)
    session.send('Network.enable',dict(maxResourceBufferSize=48000000,maxTotalBufferSize=130000000))
    return page

def visit(browser):
    count=0
    throttle=0
    page=tab(browser)
    def delivered(cid):
        return any((directory/rec['name']).is_file() and rec['page']not in skip for rec in files[cid])
    for cid in sorted(files,key=delivered):
        choices=files[cid]
        for choice in choices:
            if choice['page']in skip:continue
            path=directory/choice['name']
            if path.is_file() and path.stat().st_size==choice['bytes']:break
            src=choice['source']
            assert src.startswith('https://upload.wikimedia.org/wikipedia/commons/')
            ok=False
            for trial in range(3):
                try:
                    response=page.goto(src,wait_until='load',timeout=90000)
                    if response.status==429:
                        throttle+=1
                        delay=max(80*throttle,int(response.headers.get('retry-after','100')))
                        print(cid,'rate interval',delay)
                        if throttle>=3:raise RuntimeError('sustained rate limit; resume later')
                        time.sleep(delay)
                        continue
                    if response.status in (403,404,410):break
                    if response.status!=200:
                        print(cid,response.status,flush=True)
                        time.sleep(12*(trial+1))
                        continue
                    content=response.body()
                    if len(content)!=choice['bytes'] or not response.headers.get('content-type','').startswith('image/'):
                        print(cid,'format changed',choice['title'][:29],flush=True)
                        break
                    tray=path.with_suffix('.part')
                    tray.write_bytes(content)
                    tray.replace(path)
                    with progress.open('a',encoding='utf8')as t:
                        print(cid,choice['page'],choice['bytes'],choice['title'],sep='\t',file=t)
                    count+=1
                    if count%20==0:
                        print(count,'new originals',cid,flush=True)
                        page.close()
                        page=tab(browser)
                    ok=True
                    throttle=0
                    break
                except Error as e:
                    print(cid,'browser',e.message[:75],flush=True)
                    time.sleep(12+trial*8)
            time.sleep(4.6)
            if ok:break
    print('saved',count,flush=True)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=p.chromium.executable_path)
    try:visit(browser)
    finally:browser.close()
