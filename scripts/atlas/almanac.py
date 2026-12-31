"""Compile the editorial microseasons with place and image metadata. Photos are not copied."""
import json,re
from pathlib import Path

atlas=Path('public/atlas')
places=json.loads((atlas/'gazetteer.json').read_bytes())
cities={k:(name,kana.replace(' ',''))for k,name,kana,*_ in places['places']}
regions={f'{n:02}':p[0]for n,p in enumerate(places['prefs'],1)}
photos={r[0]:r for f in (atlas/'pictures').glob('??.json')for r in json.loads(f.read_bytes())}
terms=[]
for row in Path('content/saijiki.txt').read_text('utf8').splitlines():
    if row.startswith('## '):
        term,reading,color,hue=row[3:].split('|')
        terms.append(dict(name=term,kana=reading,color=color,hue=hue,leaves=[]))
    elif row:
        pid,name,kana,gloss,guide,example,sound,translation,options=row.split('|')
        before,answer,after=re.split(r'[\[\]]',example)
        line=before+answer+after
        choices=options.split('／')
        assert len({*choices,answer})==3 and re.fullmatch('[ぁ-ゖー]+',sound),row
        _,title,_,_,cid,artist,slug,_,_,when,_,ext=photos[pid]
        assert (atlas/'photo'/(pid+'.'+ext)).is_file()
        city,yomi=cities[cid]
        image=dict(pid=pid,src='/atlas/photo/'+pid+'.'+ext,city=city,yomi=yomi,cid=cid,
            region=regions[cid[:2]],title=title,artist=artist,key=slug,date=when[:10] if re.match(r'\d{4}-\d{2}-\d{2}',when) else '')
        terms[-1]['leaves'].append(dict(name=name,kana=kana,gloss=gloss,guide=guide,example=line,
            answer=answer,reading=sound,meaning=translation,options=choices,photo=image))
assert len(terms)==24 and all(len(t['leaves'])==3 for t in terms)
images=[leaf['photo'] for t in terms for leaf in t['leaves']]
for k,count in [('pid',72),('cid',72),('region',47)]:
    assert len({p[k]for p in images})==count,k
print('24 terms, 72 lessons and original photographs, 47 prefectures',images[0]['region'],images[-1]['region'])
Path('src/data/saijiki.json').write_text(json.dumps(terms,ensure_ascii=False,separators=(',',':')),encoding='utf8')
