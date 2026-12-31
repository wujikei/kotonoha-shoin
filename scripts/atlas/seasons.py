"""G02-22: 1991–2020 climatic normals at each mapped anchor. Keep the noncommercial layer independent."""
from coordinates import stash,save,json
from collections import defaultdict
from cities import municipal
from sources import get
import sys,zipfile,time,re

def mesh(lon,lat):
    x=int((lon-100)*80)
    y=int(lat*120)
    return f'{y//80:02d}{x//80:02d}{y//10%8}{x//10%8}{y%10}{x%10}'

def cells(path,keys):
    with zipfile.ZipFile(path) as z:
        data=z.read(next(n for n in z.namelist() if n.endswith('.geojson')))
        for line in data.splitlines():
            if b'"G02_001"' not in line:continue
            code=re.search(rb'"G02_001":\s*"(\d+)"',line)[1].decode()
            if code not in keys:continue
            p=json.loads(line.rstrip(b' \t,'))['properties']
            def value(index,low=0,high=30000):
                v=p[f'G02_{index:03d}']
                return v if v!=None and low<=v<=high else None
            yield code,{
                'mesh':code,
                'heat':[value(17+n*3,-450,420) for n in range(12)],
                'rain':[value(2+n) for n in range(12)],
                'sun':[value(59+n,0,5000)for n in range(12)],
                'snow':value(58,0,1250),
            }

def build(fetch=False):
    bykey=defaultdict(lambda:defaultdict(list))
    for t in municipal():
        code=mesh(float(t['lng']),float(t['lat']))
        bykey[code[:4]][code].append(t['cid'])
    result=defaultdict(dict)
    for j,(k,region) in enumerate(sorted(bykey.items())):
        path=stash/f'weather/{k}.zip'
        if not path.exists() and fetch:
            get((f'weather/{k}.zip',f'https://nlftp.mlit.go.jp/ksj/gml/data/G02/G02-22/G02-22_{k}-jgd_GML.zip'))
            time.sleep(1.25)
        if not path.exists():continue
        for code,summary in cells(path,set(region)):
            for city in region[code]:
                result[city[:2]][city]=summary
        if j%15==0:print(j,len(bykey),k,flush=True)
    missing=[t['cid']+' '+t['city']for t in municipal() if t['cid'] not in result[t['cid'][:2]]]
    for p,rows in result.items():
        if rows:save('weather/'+p+'.json',rows)
    print('found',sum(len(r)for r in result.values()),'missing',missing[:12])
    print('valid',sum(not any(None in row[k] for k in ('sun','rain','heat'))for reg in result.values() for row in reg.values()))
    print(result['13'].get('13104'))
if __name__=='__main__':build('fetch'in sys.argv)
