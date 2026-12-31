"""Build the local plate index from intact, credited Commons originals. One plate per place missing from FIND/47."""
from postcards import views
from landscapes import space,agent,save,html,Image
from coordinates import out,json
from collections import Counter
from urllib.parse import unquote
import re,requests,time,sys,unicodedata,hashlib
from pathlib import Path

def decode(x):return unicodedata.normalize('NFC',x.replace('_',' ')).strip()
def metadata():
    files={}
    for f in sorted((space/'info').glob('*.json')):
        data=json.loads(f.read_bytes())
        aliases={}
        for doc in data['pages'].values():
            if not doc.get('imageinfo'):continue
            info=doc['imageinfo'][0]
            meta=info['extmetadata']
            def field(x):
                body=meta.get(x,{}).get('value','')
                if not body:return ''
                return ' '.join(html.fromstring('<div>'+body+'</div>').text_content().split())
            credit=field('Attribution') or field('Artist')
            short=field('LicenseShortName')
            title=doc['title']
            if field('Restrictions') or (not short.startswith('CC BY')and short not in ('CC0','Public domain')):continue
            if not credit or len(credit)>110 or re.search(r'(?i)(assumed|montage|compilation|composite|composition by|no machine|unknown author|不明|Anonym|attribution missing)',credit):continue
            url=info['url']
            if not url.startswith('https://upload.wikimedia.org/') or info['mime'] not in ('image/jpeg','image/png','image/webp'):continue
            if info['size']>16000000 or info['width']<1000 or info['height']<580:continue
            if info['width']/info['height']<1.0 or info['width']/info['height']>4.4:continue
            urlLicense=field('LicenseUrl').replace('http:','https:')
            if short=='Public domain':urlLicense='https://commons.wikimedia.org/wiki/Commons:Public_domain'
            elif not urlLicense.startswith('https://creativecommons.org/'):continue
            ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[info['mime']]
            pid=str(doc['pageid'])
            aliases[title]=dict(page=pid,credit=credit,license=short,url=urlLicense,title=title[5:],source=url,
                                name=pid+'.'+ext,bytes=info['size'],w=info['width'],h=info['height'])
        for a in reversed(data.get('normalized',[])+data.get('redirects',[])):
            if a['to'] in aliases:aliases[a['from']]=aliases[a['to']]
        for title,entry in aliases.items():files[decode(title[5:])]=entry
    return files

def shortlist():
    choices=views()
    index=metadata()
    print(len(index),'eligible')
    result={}
    reasons=Counter()
    for cid,items in sorted(choices.items()):
        selected=[]
        for score,name,title,q in items:
            if score<1:continue
            if re.search('(?i)(montage|montazh|collage|composite|ポスター|復元図|絵図|Aerial photograph of|kokudo|昭和.*航空|satellite|記念スタンプ)',title):continue
            doc=index.get(decode(title))
            if not doc:continue
            quality=min(1,doc['w']/2200)*(.77 if doc['w']/doc['h']>2.8 else 1)
            if doc['bytes']>9000000:quality*=.78
            if not name and re.search(r'(?i)town|village|city|office|役場|yakuba|庁|townhall',title):quality*=.65
            selected.append((score*quality,dict(**doc,label=name,subject=q)))
        if not selected:continue
        selected.sort(key=lambda a:-a[0])
        result[cid]=[v for _,v in selected]
    print('cities',len(result),'candidates',sum(map(len,result.values())),'MB',sum(x[0]['bytes'] for x in result.values())//10**6)
    return result

def download(candidates):
    client=requests.Session()
    client.headers.update(agent)
    rejected=omissions()
    completed=0
    pool=space/'source'
    pool.mkdir(exist_ok=True)
    for cid,options in candidates.items():
        for data in options:
            if data['page'] in rejected:continue
            path=pool/data['name']
            if path.exists() and path.stat().st_size==data['bytes']:break
            url=data['source']
            success=False
            for attempt in range(3):
                try:
                    r=client.get(url,timeout=(18,80))
                    if r.status_code==429:
                        delay=max(70,int(r.headers.get('Retry-After','120')))
                        print('rate limit',delay,flush=True)
                        time.sleep(delay)
                        continue
                    if r.status_code in [403,404,410]:break
                    r.raise_for_status()
                    if len(r.content)!=data['bytes']:break
                    import io
                    with Image.open(io.BytesIO(r.content)) as im:
                        assert im.size==(data['w'],data['h'])
                        im.verify()
                    temp=path.with_suffix('.part')
                    temp.write_bytes(r.content)
                    temp.replace(path)
                    completed+=1
                    if completed%20==0:print('new plates',completed,cid,flush=True)
                    success=True
                    break
                except (requests.RequestException,ValueError,AssertionError,OSError) as err:
                    print(cid,type(err).__name__,flush=True)
                    time.sleep(7+12*attempt)
            time.sleep(2.8)
            if success:break
    print('downloaded',completed,flush=True)

def omissions():
    file=Path(__file__).with_name('omit-plates.txt')
    return set(file.read_text('utf8').split()) if file.exists() else set()

def publish(candidates):
    import shutil
    rejected=omissions()
    album=out/'album'
    album.mkdir(exist_ok=True)
    groups={f'{k:02d}':{}for k in range(1,48)}
    used=set()
    preferred=json.loads(Path(__file__).with_name('preferred-plates.json').read_bytes())
    for cid,options in candidates.items():
        for data in sorted(options,key=lambda item:item['page']!=preferred.get(cid)):
            if data['page'] in rejected:continue
            photo=space/'source'/data['name']
            if not photo.exists() or photo.stat().st_size!=data['bytes']:continue
            target=album/photo.name
            if not target.exists():shutil.copyfile(photo,target)
            if target.stat().st_size!=data['bytes']:raise ValueError(target)
            used.add(photo.name)
            citation={k:v for k,v in data.items() if k not in ('source','bytes','w','h')}
            citation['source']=data['source'].split('?')[0]
            groups[cid[:2]][cid]=citation
            break
    for pid,index in groups.items():save('plates/'+pid+'.json',index)
    print('allocated',sum(map(len,groups.values())),'files',len(used),'unassigned',len(list(album.glob('*')))-len(used))
if __name__=='__main__':
    curated=space/'curated.json'
    options=json.loads(curated.read_bytes()) if curated.exists() and 'direct' not in sys.argv else shortlist()
    if 'download'in sys.argv:download(options)
    if 'publish'in sys.argv:publish(options)
