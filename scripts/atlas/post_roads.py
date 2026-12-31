"""Project CODH 江戸宿場データセット v1.1 and 江戸主要街道データセット v4 (CC BY 4.0)."""
from coordinates import np,sh,stash,out,save,json,to_xy,project
from boundaries import polygons
from lxml import html
from collections import defaultdict
from zipfile import ZipFile
import sqlite3,requests

folder=stash/'edo'
def sources():
    folder.mkdir(exist_ok=True)
    for name,url in {
        'post.html':'https://codh.rois.ac.jp/historical-gis/edo-post/',
        'post.geojson':'https://geoshape.ex.nii.ac.jp/edo/post/post.geojson',
        'route.zip':'https://codh.rois.ac.jp/historical-gis/edo-road/geopackage.zip',
    }.items():
        f=folder/name
        if not f.exists():
            r=requests.get(url,timeout=45)
            r.raise_for_status()
            f.write_bytes(r.content)

def encode(coords):
    absolute=np.round(np.array(coords)*10000).astype('int64')
    return np.diff(absolute,axis=0,prepend=np.array([[0,0]])).flatten().tolist()

def build():
    sources()
    with sqlite3.connect(':memory:')as db, ZipFile(folder/'route.zip')as z:
        db.deserialize(z.read('geopackage/edo-road-v4.gpkg'))
        assert db.execute('select srs_id from gpkg_contents').fetchone()==(4326,)
        geom=defaultdict(list)
        for _,blob,road,name,alt,origin,dest in db.execute('select * from road_codh_260731 order by numbering'):
            assert blob[3]==3
            line=project(sh.from_wkb(blob[40:]))
            assert line.geom_type=='LineString'
            geom[road.split('-')[0]].append(line)
            if road=='R823':extra=[road,name,alt,origin,dest]

    data={}
    for tr in html.fromstring((folder/'post.html').read_text('utf8')).xpath('//tr[td]'):
        road,name,alt,origin,dest,_,_= [t.text_content().strip()for t in tr.xpath('./td')]
        data[road]=dict(id=road,name=name,alt=alt,origin=origin,dest=dest,tracks=len(geom[road]),posts=[])
    road,name,alt,origin,dest=extra
    data[road]=dict(id=road,name=name,alt=alt,origin=origin,dest=dest,tracks=len(geom[road]),posts=[])
    keys,areas=polygons()
    idx=sh.STRtree(areas)
    posts=json.loads((folder/'post.geojson').read_bytes())['features']
    points=np.array([to_xy(*p['geometry']['coordinates'])for p in posts])
    nearest=idx.nearest(sh.points(points))
    towns={p[0]:p[1]for p in json.loads((out/'gazetteer.json').read_bytes())['places']}
    parents={name:k for k,name in towns.items() if name.endswith('市')}
    toc=defaultdict(lambda:defaultdict(list))
    for row,i,pt in zip(posts,nearest,points):
        r=row['properties']
        k=keys[i]
        assert sh.Point(pt).distance(areas[i])<.12
        road=r['road_id']
        seq=data[road]['posts']
        assert r['id']==f'{road}-{len(seq)+1:03d}',r
        assert r['name']and r['yomi']and r['shukuba_id']
        coords=row['geometry']['coordinates']
        seq.append([r['shukuba_id'],r['name'],r['yomi'],r['kg'],k,*coords,r['serial']])
        pointer=[data[road]['name'],r['name'],road,len(seq),r['yomi']]
        toc[k[:2]][k].append(pointer)
        if ' 'in towns[k]:
            parent=parents[towns[k].split()[0]]
            assert parent[:2]==k[:2]
            toc[k[:2]][parent].append(pointer)
    for n in range(1,48):
        code=f'{n:02d}'
        save('passages/'+code+'.json',toc[code])
    for road,tracks in geom.items():
        if not tracks:continue
        save('routes/'+road+'.json',[encode(track.coords) for track in tracks])

    kiso=geom['R002'][0]
    post=data['R002']['posts']
    part=post[33:44]
    assert [p[1]for p in part]==['贄川','奈良井','藪原','宮ノ越','福島','上松','須原','野尻','三留野','妻籠','馬籠']
    from shapely.ops import substring
    cut=[kiso.project(sh.Point(to_xy(*p[5:7])))for p in (part[-1],part[0])]
    save('routes/kiso.json',[encode(substring(kiso,*cut).coords)])
    stats=[len(data),sum(r['tracks']for r in data.values()),len(posts),len(set(p['properties']['shukuba_id']for p in posts))]
    assert stats==[91,47,1569,1421],stats
    save('postroads.json',list(data.values()))
    print(stats,len(set(nearest)),'municipal boundaries',len(set(v['properties']['yomi']for v in posts)),'readings')

if __name__=='__main__':build()
