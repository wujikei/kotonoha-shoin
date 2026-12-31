from pathlib import Path
from math import pi
import json, csv, math, numpy as np, shapely as sh
from pyogrio.raw import read
from sources import stash

out = Path('public/atlas')
out.mkdir(exist_ok=True,parents=True)
world = 65536
base = (122.0,21,155,46.5)

def readcsv(file):
    with open(stash/file,encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))

def save(name,data):
    f = out/name
    f.parent.mkdir(exist_ok=True,parents=True)
    f.write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False,allow_nan=False),'utf-8')

def layers(name, bbox=(117,15,156,51),columns=None,encoding='UTF-8'):
    h,_,g,values=read(str(stash/name),bbox=bbox,columns=columns,encoding=encoding)
    return sh.from_wkb(g),dict(zip(h['fields'],values))

def projection(x,y):
    return (x + 180)*world/360,(1-np.arcsinh(np.tan(np.radians(y)))/pi)*(world/2)

def project(g):
    return sh.transform(g,projection,interleaved=False)

def to_xy(lon,lat):
    return (lon+180)*world/360,(1-math.asinh(math.tan(math.radians(lat)))/pi)*world/2

def to_ll(x,y):
    return x*360/world-180, 180/math.pi*math.atan(math.sinh(math.pi*(1-2*y/world)))

def world_land():
    land,names=layers('countries.zip',columns=['ADM0_A3'])
    geom=sh.intersection(land,sh.box(116,13,156,51))
    japan = geom[names['ADM0_A3']=='JPN'][0]
    return project(japan),project(geom[names['ADM0_A3']!='JPN'])

def cover(g,tile,pad):
    parts=sh.get_parts(g)
    parts=parts[~sh.is_empty(parts)]
    tree=sh.STRtree(parts)
    x0,y0,x1,y1=sh.total_bounds(parts)
    xs,ys=np.meshgrid(np.arange(int(x0//tile),int(x1//tile)+1),np.arange(int(y0//tile),int(y1//tile)+1))
    a,b=xs.ravel(),ys.ravel()
    box=sh.box(a*tile-pad,b*tile-pad,(a+1)*tile+pad,(b+1)*tile+pad)
    valid=set(tree.query(box,predicate='intersects')[0])
    return {(int(a[i]),int(b[i])) for i in valid}

def detailed_tiles():
    land,_=world_land()
    tiles=cover(land,64,9)
    for c in readcsv('cities.csv'):
        x,y=to_xy(float(c['lng']),float(c['lat']))
        tiles.add((int(x//64),int(y//64)))
    return tiles

if __name__=='__main__':
    i=detailed_tiles()
    print(len(i),min(i),max(i))
