"""Index unaltered public-domain sheets. Observation coordinates are measured on a 388 × 283 proof."""
from pathlib import Path
from PIL import Image
import hashlib,json,re,shutil,sys
from road_plates import folder,cache,metadata

atlas=folder.parent
special={
    'K01':('木曾街道 続ノ壱 日本橋雪之曙','渓斎英泉','Wikimedia Commons','https://commons.wikimedia.org/wiki/File:Kisokaido_Nihonbashi.jpg'),
    'K69':('木曽海道六拾九次之内 草津追分','歌川広重','Minneapolis Institute of Art · P.75.51.515 · Gift of Louis W. Hill, Jr.','https://collections.artsmia.org/art/62005'),
    'K70':('木曾海道六拾九次之内 大津','歌川広重','Wikimedia Commons','https://commons.wikimedia.org/wiki/File:Kisokaido69_Otsu.jpg'),
    'T14':('東海道五拾三次 原・朝之富士','歌川広重','The Met · JP484 · Rogers Fund, 1918','https://www.metmuseum.org/art/collection/search/36935'),
}

def catalog(key,ref):
    if key in special:
        img=folder/(ref+'.jpg')
        if not img.exists():shutil.copyfile(cache/img.name,img)
        return img,special[key]
    pid=int(ref)+(1306000 if key[0]=='K'else 1309000)
    meta=metadata(json.loads((cache/f'ndl-{pid}.json').read_bytes()))
    assert meta['Access Restrictions']=='PDM'
    assert meta['Bibliographic ID']==('023973141'if key[0]=='K'else'000007309963')
    creator='渓斎英泉'if '英泉'in meta['Creator']else'歌川広重'
    assert '広重'in meta['Creator']or '英泉'in meta['Creator']
    return folder/f'{pid}.jpg',(meta['Title'].replace('　',' '),creator,'国立国会図書館','https://dl.ndl.go.jp/pid/'+str(pid))

def index():
    data={'R002':{},'R001':{}}
    checks={}
    rows=json.loads((atlas/'postroads.json').read_bytes())
    seen=set()
    for line in Path('content/kaido.txt').read_text('utf8').splitlines():
        if not line.strip():continue
        key,ref,geometry,jp,kana,zh,guide,*terms=[s.strip() for s in line.split('|')]
        assert re.fullmatch('[TK][0-9]{2}',key) and key not in seen,key
        seen.add(key)
        assert re.fullmatch('[ぁ-ゖー]+',kana),line
        image,(title,artist,credit,url)=catalog(key,ref)
        assert image.name not in checks
        checks[image.name]=hashlib.sha256(image.read_bytes()).hexdigest()
        with Image.open(image)as img:
            w,h=img.size
            assert img.format=='JPEG'
            img.verify()
        x,y,a,b=map(int,geometry.split())
        s=max(w/388,h/283)
        left,top=(388-w/s)/2,(283-h/s)/2
        assert left<=x<=388-left-a+.6 and top<=y<=283-top-b+.6,(key,(w,h),geometry,left,top)
        if ref.isdigit():
            x-=5;y-=5;a+=10;b+=10
        frame=[round((x-left)*s),round((y-top)*s),round(a*s),round(b*s)]
        words=[]
        for fact in terms:
            word,yomi,meaning,u,v=fact.split()
            assert re.fullmatch('[ぁ-ゖー]+',yomi),fact
            px=round((int(u)-x)*100/a,2)
            py=round((int(v)-y)*100/b,2)
            assert 0<px<100 and 0<py<100,(key,word,px,py)
            words.append([word,yomi,meaning,px,py])
        assert len(words)==2 and words[0][1]!=words[1][1]
        road='R002' if key[0]=='K' else 'R001'
        n=int(key[1:])
        name=rows[int(road[-1])-1]['posts'][n-1][1]
        if '--titles'in sys.argv:print(key,name,title)
        data[road][n]=dict(title=title,artist=artist,credit=credit,url=url,file=image.name,w=w,h=h,frame=frame,
                           guide=guide,sentence=[jp,kana,zh],words=words)
    if '--proof'not in sys.argv:
        assert set(data['R002'])==set(range(1,71)) and set(data['R001'])==set(range(1,56))
    for road,plates in data.items():
        ordered={i:plates[i]for i in sorted(plates)}
        (atlas/f'print-{road}.json').write_text(json.dumps(ordered,ensure_ascii=False,separators=(',',':')),'utf-8')
    (cache/'checked-plates.json').write_text(json.dumps(checks,indent=2)+'\n')
    print(len(seen),'sheets,',2*len(seen),'points,',len(set(v for v in checks.values())),'originals')
    assert len(set(checks.values()))==len(checks)

if __name__=='__main__':index()
