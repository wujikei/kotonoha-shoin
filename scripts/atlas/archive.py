"""Reproject the CODH historical municipal data. Derived administrative layers: CC BY-SA 4.0."""
from collections import defaultdict
from coordinates import *
from cities import municipal
from terrain_sources import years

def pack_ring(pts):
    data=np.rint(pts*64).astype('i4')
    if len(data)>1 and (data[-1]==data[0]).all():data=data[:-1]
    data[1:]-=data[:-1].copy()
    return data.reshape(-1).tolist()

def shape(geom,minimum=.002):
    paths=[]
    for poly in sh.get_parts(geom):
        if poly.geom_type!='Polygon' or poly.area<minimum:continue
        for ring in sh.get_rings(poly):
            path=pack_ring(sh.get_coordinates(ring))
            if len(path)>=6:paths.append(path)
    return paths

def snapshot(year,pid):
    t=json.loads((stash/f'archive/{year}/{pid}.json').read_bytes())
    sc,off=np.array(t['transform']['scale']),np.array(t['transform']['translate'])
    arcs=[]
    for arc in t['arcs']:
        coords=np.cumsum(np.array(arc),axis=0)*sc+off
        arcs.append(np.array(projection(*coords.T)).T)
    def ring(refs):
        parts=[arcs[i] if i>=0 else arcs[~i][::-1] for i in refs]
        return np.vstack([p[:-1,:] for p in parts]+[parts[-1][-1:,:]])
    def poly(ids):
        ext=ring(ids[0])
        if len(ext)<4:return None
        holes=[p for p in map(ring,ids[1:]) if len(p)>3]
        return sh.Polygon(ext,holes)
    res=[]
    for f in t['objects']['city']['geometries']:
        props=f['properties']
        rings=f['arcs'] if f['type']=='MultiPolygon' else [f['arcs']]
        parts=[p for p in map(poly,rings) if p is not None and not p.is_empty]
        if not parts:continue
        name=f['id']
        simple=props.get('N03_004') or name
        geom=sh.MultiPolygon(parts)
        if not sh.is_valid(geom):geom=sh.buffer(geom,0)
        res.append((name,simple,geom))
    return res

def build():
    towns=list(municipal())
    positions=sh.points([to_xy(float(c['lng']),float(c['lat'])) for c in towns])
    result=defaultdict(list)
    for date in years:
        year=date[:4]
        mapping={}
        counter=0
        extents={}
        for p in range(1,48):
            pid=f'{p:02d}'
            entries=snapshot(year,pid)
            counter+=len(entries)
            geometries=np.array([t[2] for t in entries])
            index=sh.STRtree(geometries)
            for loc,i in zip(*index.query(positions,predicate='covered_by')):
                cid=towns[loc]['cid']
                if cid not in mapping or cid[:2]==pid:
                    name=entries[i][0].strip()
                    if '所属未定' not in name:mapping[cid]=name
            slim=sh.simplify(geometries,.09)
            save(f'period/{year}/{pid}.json',[
                [name,simple,shape(geom)] for (name,simple,_),geom in zip(entries,slim) if not geom.is_empty])
            extents[pid]=np.round(sh.total_bounds(geometries),2).tolist()
        save(f'period/{year}/bounds.json',extents)
        for c in towns:result[c['cid']].append(mapping.get(c['cid'],''))
        print(year,counter,'areas',len(mapping),'matches')
    save('period/names.json',result)
    print({k:result[k] for k in ['01100','26100','13104','22203','47201']})
if __name__=='__main__':build()
