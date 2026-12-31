"""Search-only packets. Source rows and geometry stay split by prefecture."""
import zlib,sys
from coordinates import out,save,json
from cities import script,OpenCC
from functools import lru_cache

cn=OpenCC('t2s')

@lru_cache(None)
def convert(char):return cn.convert(script(char))

def alias(x):
    name=''.join(map(convert,x))
    return '' if name==x else name

def bundle(name,rows):
    data=json.dumps(rows,separators=(',',':'),ensure_ascii=False).encode('utf8')
    path=out/'lookup'/(name+'.dat')
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(zlib.compress(data,9))
    print(name,len(rows),path.stat().st_size,flush=True)

def stories(chapters):
    pieces=[]
    for k,v in chapters.items():
        w=[v[a] for a in ['lead','art','food','festival','now','language']]
        for a in ['timeline','people','words','sentence']:
            w.extend(m if isinstance(m,str) else ' '.join(m) for m in v[a])
        pieces.append([k,k,v['title'],'',' '.join(w)])
    bundle('field',pieces)

def archive():
    ledgers={k:[] for k in ['people','works','produce','festivals','years']}
    for path in sorted((out/'local').glob('?????.json')):
        city=json.loads(path.read_bytes())
        for name,rows in ledgers.items():
            for i,(label,remark,slug) in enumerate(city[name]):
                if name=='years':
                    label,remark=f'{label}年 {remark}'.strip(),slug
                rows.append([str(i),path.stem,label,remark,alias(label+' '+remark)])
    for name,rows in ledgers.items():bundle(name,rows)

def features(name):
    if name=='archive':return archive()
    types=json.loads(open('src/data/venueTypes.json',encoding='utf8').read()) if name=='venues' else {}
    rows=[]
    for path in sorted((out/name).glob('??.json')):
        for r in json.loads(path.read_bytes()):
            kind=r[5] if name=='stations' else ''
            if name=='venues':
                term=types[r[7]]
                kind=' '.join(term[:3])
            rows.append([r[0],r[4],r[1],'' if name=='pictures' else r[6],(alias(r[1])+' '+kind).strip()])
    bundle(name,rows)

if __name__=='__main__':
    for name in sys.argv[1:] or ['stations','nature','rivers','pictures','sites','old','venues','archive']:features(name)
