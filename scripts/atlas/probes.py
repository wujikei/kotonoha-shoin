"""Derive label anchors and descriptive features from the same geometry actually painted on screen."""
from archive import *
from cities import municipal
from coordinates import stash
import math,sys
from collections import Counter

def district_labels():
    points={t['cid']:to_xy(float(t['lng']),float(t['lat']))for t in municipal()}
    names={t['cid']:t['city'] for t in municipal()}
    parents={s.split(' ')[0]for s in names.values() if ' ' in s}
    keys=[k for k,name in names.items()if name in parents]
    anchors=sh.points([points[k] for k in keys])
    current={}
    for stamp in [s[:4] for s in years]+['2026']:
        for path in sorted((out/'period'/stamp).glob('??.json')):
            filled=[]
            for code,label,rings,*_ in json.loads(path.read_bytes()):
                if not rings:continue
                polys=[sh.Polygon(np.cumsum(np.asarray(line).reshape((-1,2)),axis=0)/64) for line in rings]
                body=max(polys,key=lambda p:p.area)
                p=body.representative_point()
                if stamp=='2026':
                    for i in np.nonzero(sh.covers(body,anchors))[0]:
                        cid=keys[i]
                        if names[code].startswith(names[cid]+' '):current[cid]=code
                filled.append([code,label,rings,[round(p.x,2),round(p.y,2)]])
            save('period/'+stamp+'/'+path.name,filled)
        print('labels',stamp,flush=True)
    save('period/councils.json',{k:v for k,v in current.items()if k!=v})
    print(current)

if __name__=='__main__' and 'anchors' in sys.argv:
    district_labels()

def corners():
    from math import cos, radians, atan2, degrees, hypot
    towns=list(municipal())
    location={c['cid']:np.array([float(c['lng']),float(c['lat'])]) for c in towns}
    db=json.loads((out/'gazetteer.json').read_bytes())
    capitals={c[4][:2]:c[4] for c in db['prefs']}
    provinces=defaultdict(dict)
    theme=['stations','sites','nature','old','venues']
    sets={k:defaultdict(list) for k in theme}
    for k in theme:
        for source in (out/k).glob('??.json'):
            for row in json.loads(source.read_bytes()):sets[k][row[4]].append(row)
    theme.append('rivers')
    sets['rivers']={}
    for source in (out/'banks').glob('??.json'):
        sets['rivers'].update(json.loads(source.read_bytes()))
    coords=np.array(list(location.values()))
    names=np.array(list(location.keys()))
    labels={t['cid']:t['city'] for t in towns}
    for c in towns:
        cid=c['cid']
        short=cid[:2]
        members=[cid]+[k for k,v in labels.items() if v.startswith(labels[cid]+' ')]
        point=location[cid]
        def offset(xy):
            delta=xy-point
            delta[...,0]*=np.cos(np.radians((xy[...,1]+point[1])/2))
            return delta*111.195
        projected=offset(coords)
        length=np.linalg.norm(projected,axis=1)
        def orient(xy):
            km=hypot(*xy)
            ang=degrees(atan2(xy[0],xy[1]))%360
            return round(ang/45)%8,round(km,1)
        neighbors=np.argsort(length)
        options=[]
        for i in neighbors:
            k=names[i]
            if k in members or length[i]<1.2 or labels[cid].startswith(labels[k]+' '):continue
            if len(options)>0 and length[i]>max(45,options[0][2]*4):break
            angle,d=orient(projected[i])
            if any(w[1]==angle for w in options):continue
            options.append([str(k),angle,d])
            if len(options)>=4:break
        cap=capitals[short]
        bearing=orient(offset(location[cap]))
        summary={'toward':options,'seat':bearing,'paths':{}}
        for key in theme:
            gathers=sets[key].get(cid,[]) if key=='rivers' else [row for c in members for row in sets[key][c]]
            if not gathers:continue
            pts=np.array([r[2:4] for r in gathers],dtype='float64')
            deltas=offset(pts)
            distances=np.linalg.norm(deltas,axis=1)
            selected=int(np.argmin(distances))
            row=gathers[selected]
            summary['paths'][key]=[row[0],row[1],row[4],int(len(gathers)),*orient(deltas[selected])]
        assert options,cid
        provinces[short][cid]=summary
    for pid,v in provinces.items():save('context/'+pid+'.json',v)
    print('markers',Counter(len(v['paths']) for p in provinces.values()for v in p.values()))
    print(provinces['26']['26100'],provinces['47']['47381'])

if __name__=='__main__' and 'cities'in sys.argv:corners()
