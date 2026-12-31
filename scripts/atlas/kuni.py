"""CODH『旧国・旧郡境界データセット』. Geometry and its index kept separate (CC BY-NC 4.0)."""
from archive import *
from directory import doc
from sources import get,stash
import re,json,time,sys

url='https://geoshape.ex.nii.ac.jp/kg/'
def acquire():
    def load(relative,web):
        if (stash/relative).exists():return
        if not get((relative,url+web)):raise FileNotFoundError(relative)
        time.sleep(1.4)
    load('kuni-list.html','resource/')
    provinces=doc('kuni-list.html').xpath('//a[starts-with(@href,"K")]/text()')
    assert len(provinces)==85
    for code in provinces:
        load('kuni/'+code+'.geojson','geojson/'+code+'.geojson')
    districts=[]
    for code in provinces:
        k='kuni/'+code+'.html'
        load(k,'resource/'+code+'.html')
        districts.extend(doc(k).xpath('//a[starts-with(@href,"G")]/text()'))
    print(len(districts),'districts',flush=True)
    for i,code in enumerate(districts):
        load('kuni/'+code+'.geojson','geojson/'+code+'.geojson')
        if i%50==49:print('districts',i+1,flush=True)

def load_shape(path):
    features=json.loads(path.read_bytes())['features']
    props=features[0]['properties']
    geom=project(sh.from_geojson(path.read_bytes()))
    polys=[p for g in sh.get_parts(geom) for p in sh.get_parts(g) if p.geom_type=='Polygon']
    form=sh.MultiPolygon(polys)
    if not form.is_valid:form=form.buffer(0)
    assert not form.is_empty
    return props,form

def label(form):
    p=max(sh.get_parts(form),key=lambda g:g.area).representative_point()
    return [round(p.x,2),round(p.y,2)]

def generate(short=False):
    source=stash/'kuni'
    cities=list(municipal())
    centers=sh.points([to_xy(float(c['lng']),float(c['lat']))for c in cities])
    labels={}
    index={}
    edges=[]
    bounds={}
    for path in sorted(source.glob('K*.geojson')):
        p,form=load_shape(path)
        code=p['id']
        title=p['name']
        labels[code]=[title,p['yomi']]
        for pivot in np.nonzero(sh.covers(form,centers))[0]:index[cities[pivot]['cid']]=[code,'']
        edges.append([code,title,shape(form.simplify(.52)),label(form)])
        bounds[code]=np.round(form.bounds,2).tolist()
    assert len(edges)==85
    save('period/kuni/map.json',edges)
    save('period/kuni/bounds.json',{} if short else bounds)
    if not short:
        groups=defaultdict(list)
        paths=sorted(source.glob('G*.geojson'))
        assert len(paths)==806,len(paths)
        for path in paths:
            p,form=load_shape(path)
            name=p['name']
            code=p['id']
            province=p['kuni_id']
            labels[code]=[name,p.get('yomi') or '']
            groups[province].append([code,name,shape(form.simplify(.106)),label(form)])
            for pivot in np.nonzero(sh.covers(form,centers))[0]:
                index[cities[pivot]['cid']]=[province,code]
        for id in bounds:save('period/kuni/'+id+'.json',groups[id])
    from old_kana import spoken
    labels=spoken(labels)
    save('period/kuni/index.json',{'names':labels,'towns':index})
    print(len(labels),len(index),'with districts',sum(bool(i[1]) for i in index.values()))
    for cid in ['13104','26100','01100','47201','27202']:
        print(cid,[labels.get(k) for k in index.get(cid,[])])

if __name__=='__main__':
    if 'fetch' in sys.argv:acquire()
    else:generate('provinces' in sys.argv)
