"""Check the editorial bibliography for moved, missing or blocked resources."""
from pathlib import Path
from urllib.parse import urlsplit
from concurrent.futures import ThreadPoolExecutor
import sys,json,time,requests,random,re
from collections import defaultdict,Counter
from sources import stash
from wikidata import headers

cache=stash/'source-audit.jsonl'

def verify(src):
    url,entries=src
    start=time.monotonic()
    status=0
    detail=''
    try:
        with requests.get(url,stream=True,headers=headers,timeout=(8,22))as response:
            status=response.status_code
            detail=response.url if response.url!=requests.utils.requote_uri(url)else ''
            if response.ok and 'html'in response.headers.get('Content-Type',''):
                prefix=next(response.iter_content(6000),b'').decode('utf8','ignore')
                title=re.search('<title[^>]*>(.*?)</title>',prefix,re.I|re.S)
                if title and re.search('^404|Not Found|Request Rejected|403 Forbidden|ページが見つかりません|ページが存在しません|Access Denied',title[1],re.I):
                    status=-1
                    detail=title[1][:100]
    except requests.RequestException as ex:
        detail=type(ex).__name__
    time.sleep(max(.1,1.35-(time.monotonic()-start)))
    return [url,status,detail,entries]

def run():
    seen={v[0]:v for r in cache.read_text('utf8').splitlines()if r for v in [json.loads(r)]} if cache.exists()else{}
    all_urls=defaultdict(list)
    for f in sorted(Path('content/fudoki').glob('*.txt')):
        for line in f.read_text('utf-8').splitlines():
            if line.startswith('## '):key=line[3:8]
            if line.startswith('源 '):
                title,url=map(str.strip,line[2:].split('|',1))
                assert urlsplit(url).scheme in ('http','https'),line
                all_urls[url].append([key,title])
    stale='retry'in sys.argv
    hosts=defaultdict(list)
    for url,entries in all_urls.items():
        if url not in seen or stale and seen[url][1]!=200:hosts[urlsplit(url).hostname].append((url,entries))
    if 'report'not in sys.argv:
        def batch(urls):return [verify(row)for row in urls]
        with cache.open('a',encoding='utf8')as f,ThreadPoolExecutor(4)as pool:
            groups=sorted(hosts.values(),key=len,reverse=True)
            for group in pool.map(batch,groups):
                for result in group:
                    seen[result[0]]=result
                    print(json.dumps(result,ensure_ascii=False),file=f,flush=True)
    errors=[]
    for url,entries in all_urls.items():
        if url not in seen or seen[url][1] not in (200,206):
            errors.append([entries[0],url,*seen.get(url,['',None,''])[1:3]])
    (stash/'broken-links.json').write_text(json.dumps(errors,ensure_ascii=False,indent=1),'utf8')
    print(len(all_urls),'pages',len(errors),'for review',Counter(x[2]for x in errors))

if __name__=='__main__':run()
