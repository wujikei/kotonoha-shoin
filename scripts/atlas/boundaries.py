"""Prepare land coverage for relief and two levels of administrative lines for the atlas."""
from zipfile import ZipFile
from collections import defaultdict
import json,sys
from coordinates import *
from archive import shape
from cities import municipal

def source():
    with ZipFile(stash/'municipal.zip') as z:
        for path in z.namelist():
            if path.endswith(('.shp','.shx','.dbf','.cpg','.prj')) and not (stash/'n03'/path).is_file():
                z.extract(path,stash/'n03')

def coast():
    geom,f=layers('n03/N03-20260101_prefecture.shp')
    print(len(geom),'pref polygons')
    geom=project(geom)
    area=sh.area(geom)
    keep=area>.00025
    raw=geom[keep]
    keys=f['N03_007'][keep]
    print(len(raw),'shore polygons')
    fine=sh.simplify(raw,.012,preserve_topology=False)
    land=sh.get_parts(fine)
    parts=land[(sh.get_type_id(land)==3)&(~sh.is_empty(land))]
    (stash/'coast.wkb').write_bytes(sh.to_wkb(sh.GeometryCollection(parts)))
    print('coast',len(parts),sh.get_num_coordinates(parts).sum())
    layers_out=[]
    pref={p['pid'].zfill(2):p['pref'] for p in readcsv('prefectures.csv')}
    for pid,name in pref.items():
        sub=raw[keys==pid+'000']
        sub=sub[sh.area(sub)>.17]
        simplified=sh.simplify(sub,.63,preserve_topology=False)
        grouped=sh.GeometryCollection(sh.get_parts(simplified))
        paths=shape(grouped,.18)
        layers_out.append([pid,name,paths])
    save('boundaries.json',layers_out)
    print('prefecture level bytes',(out/'boundaries.json').stat().st_size)

def towns():
    cities={c['cid']:c for c in municipal()}
    raw,f=layers('n03/N03-20260101.shp')
    print(len(raw),'municipal polygons')
    proj=project(raw)
    del raw
    areas=sh.area(proj)
    keep=areas>.00005
    geoms=proj[keep]
    codes=f['N03_007'][keep]
    sub=sh.simplify(geoms,.013,preserve_topology=False)
    idx=defaultdict(list)
    for i,code in enumerate(codes):idx[code].append(i)
    print('usable cities',len(idx))
    fine=stash/'geometry'
    fine.mkdir(exist_ok=True)
    bounds={}
    large=[]
    for pid in [f'{i:02d}' for i in range(1,48)]:
        group=[]
        extents=[]
        for k,v in sorted(idx.items()):
            if k[:2]!=pid or k not in cities:continue
            c=cities[k]
            poly=sh.get_parts(sub[v])
            poly=poly[(sh.get_type_id(poly)==3)&(~sh.is_empty(poly))]
            if len(poly)==0:continue
            extents.append(sh.total_bounds(poly))
            city=sh.GeometryCollection(poly)
            point=sh.Point(to_xy(float(c['lng']),float(c['lat'])))
            d=sh.distance(point,city)
            if d>.025:large.append((round(d,3),k,c['city']))
            (fine/(k+'.wkb')).write_bytes(sh.to_wkb(city))
            mid=sh.simplify(poly,.052,preserve_topology=False)
            paths=shape(sh.GeometryCollection(sh.get_parts(mid)),.006)
            if paths:group.append([k,c['city'].split()[-1],paths])
        save(f'period/2026/{pid}.json',group)
        bounds[pid]=[round(float(fn(a[j] for a in extents)),2) for j,fn in enumerate((min,min,max,max))]
    save('period/2026/bounds.json',bounds)
    print('distance',len(large),sorted(large,reverse=True)[:24])
    print('detailed cities',len(list(fine.glob('*.wkb'))))

def polygons():
    paths=sorted((stash/'geometry').glob('*.wkb'))
    ids=[p.stem for p in paths]
    collection=sh.from_wkb([p.read_bytes() for p in paths])
    return ids,collection

if __name__=='__main__':
    source()
    if 'towns' not in sys.argv:coast()
    if 'coast' not in sys.argv:towns()
