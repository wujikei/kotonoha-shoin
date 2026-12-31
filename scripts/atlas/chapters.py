"""Compile editorial field notes and check every cross-link before publication."""
from coordinates import out,readcsv,save,json
from collections import defaultdict
from pathlib import Path
from PIL import Image

def parse(block):
    first,*lines=block.strip().splitlines()
    cid,title,photo=[s.strip()for s in first.split('|')]
    ch={'id':cid,'title':title,'photo':photo,'timeline':[],'people':[],'words':[],'sources':[],'books':[]}
    tags={'景':'lead','艺':'art','味':'food','祭':'festival','今':'now','读':'language'}
    lists={'史':'timeline','人':'people','词':'words','源':'sources','书':'books'}
    for line in lines:
        if not line.strip():continue
        key,body=line.strip().split(' ',1)
        parts=[t.strip() for t in body.split('|')]
        if key in tags:ch[tags[key]]=body
        elif key in lists:
            assert len(parts)==(3 if key in ['人','词'] else 2),line
            ch[lists[key]].append(parts)
        elif key=='句':
            assert len(parts)==3,line
            ch['sentence']=parts
        else:raise ValueError(line)
    assert all(key in ch for key in list(tags.values())+['sentence']),cid
    assert len(ch['words'])>=2 and len(ch['timeline'])>=3 and ch['people'] and ch['sources'],cid
    return ch

def build():
    library=json.loads(Path('src/data/editions.json').read_bytes())
    places=json.loads((out/'gazetteer.json').read_bytes())
    towns={p[0]:p for p in places['places']}
    pics={r[0]:r for path in (out/'pictures').glob('*.json') for r in json.loads(path.read_bytes())}
    covers={k:out/'album'/v['name'] for path in (out/'plates').glob('*.json') for k,v in json.loads(path.read_bytes()).items()}
    fronts=json.loads(Path('src/atlas/fronts.json').read_bytes())
    chapters={}
    shelf=defaultdict(list)
    for f in sorted(Path('content/fudoki').glob('*.txt')):
        for block in f.read_text('utf8').split('## '):
            if not block.strip():continue
            c=parse(block)
            k=c['id']
            assert k[:2]==f.stem[:2] and k in towns and k not in chapters,k
            for link in c['books']:
                book,sep,page=link[0].partition(':')
                assert book in library,link
                link[0]=book
                if sep:
                    assert 1<=int(page)<=library[book]['pages'],link
                    link.append(int(page))
                shelf[book].append([k,towns[k][1],int(page or 0)])
            assert all(src.startswith('https://') or src.startswith('http://') for _,src in c['sources']),k
            if c['photo']:
                assert c['photo'] in pics,(k,c['photo'])
                r=pics[c['photo']]
                if r[4]!=k and not towns[r[4]][1].startswith(towns[k][1]+' '):
                    print('regional photo',k,towns[k][1],r[0],towns[r[4]][1])
                covers[k]=out/'photo'/f'{r[0]}.{r[11]}'
            if k in fronts:covers[k]=out/'fronts'/fronts[k]['name']
            with Image.open(covers[k]) as im:
                c['aspect']=round(im.width/im.height,5)
            chapters[k]=c
    for n in range(1,48):
        pid=f'{n:02d}'
        save(f'field/{pid}.json',{k:v for k,v in chapters.items() if k.startswith(pid)})
    save('field/index.json',[[k,c['title'],c['photo']] for k,c in chapters.items()])
    calls={k[:2]:[k,towns[k][1],chapters[k]['sentence'][0]] for *_,k,_ in places['prefs'] if k in chapters}
    Path('src/data/calls.json').write_text(json.dumps(calls,ensure_ascii=False,indent=2)+'\n','utf8',newline='\n')
    for links in shelf.values():
        links.sort(key=lambda x:x[2])
    Path('src/data/literaryPlaces.json').write_text(json.dumps(shelf,ensure_ascii=False,indent=2)+'\n','utf8',newline='\n')
    from lookup import stories
    stories(chapters)
    missing=[c[0] for c in places['prefs'] if c[4]not in chapters]
    print('profiles',len(chapters),'authored',sum(len(str(x)) for x in chapters.values()),'chars incl. sources')
    print('provinces remaining',len(missing),missing[:8])
if __name__=='__main__':build()
