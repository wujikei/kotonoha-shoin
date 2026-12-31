"""Pack numeric terrain measurements. No photographic images are resized or encoded here."""
import warnings, math, json, sys, zlib, functools
from pathlib import Path
import numpy as np, shapely as sh, rasterio
from rasterio.features import rasterize
from affine import Affine
from scipy.ndimage import gaussian_filter, distance_transform_edt
from coordinates import out, save, project, layers, cover, to_ll, world_land
from sources import stash

size=512
pad=18
grid=size+2*pad
with warnings.catch_warnings():
    warnings.simplefilter('ignore')
    ocean,adjacent = world_land()
    basins,labels=layers('lakes-jp.zip',encoding='cp932')
    lakes=project(basins)
    foreign = sh.get_parts(adjacent)
    local = stash/'coast.wkb'
    land=sh.from_wkb(local.read_bytes()) if local.exists() else ocean
    if not local.exists() and '--proof' not in sys.argv:raise RuntimeError('Run boundaries.py first.')
    trees=[sh.STRtree(sh.get_parts(g)) for g in (foreign,land,lakes)]

@functools.lru_cache(maxsize=192)
def read_height(z,x,y):
    source=stash/f'dem/{z}/{x}/{y}.png'
    if not source.exists():
        if z>8:
            f=read_height(8,x//4,y//4)
            return f[y%4*64:y%4*64+64,x%4*64:x%4*64+64].repeat(4,0).repeat(4,1)
        return np.full((256,256),-2600,np.float32)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore',rasterio.errors.NotGeoreferencedWarning)
        with rasterio.open(source) as src:
            r,g,b=src.read([1,2,3]).astype(np.float32)
    return 256*r+g+b/256-32768

def height_map(z,x,y):
    ratio=max(1,2**(8-z))
    n=ratio*grid
    a,b=ratio*(x*size-pad), ratio*(y*size-pad)
    data=np.empty((n,n),np.float32)
    for col in range(a//256,(a+n-1)//256+1):
        for row in range(b//256,(b+n-1)//256+1):
            i,j=col*256-a,row*256-b
            x0,x1=max(0,i),min(i+256,n)
            y0,y1=max(0,j),min(j+256,n)
            data[y0:y1,x0:x1]=read_height(max(8,z),col,row)[y0-j:y1-j,x0-i:x1-i]
    if ratio>1:
        arr=data.reshape(grid,ratio,grid,ratio)
        data=arr.mean((1,3))*.8+arr.max((1,3))*.2
    return data

def coverage(bounds,dist,width=grid):
    box=sh.box(*bounds)
    layers=[]
    for tree,value in zip(trees,(110,255,0)):
        for i in tree.query(box):
            geom=tree.geometries[i]
            if geom.area < dist*dist*.18: continue
            layers.append((geom,value))
    if not layers:return np.zeros((grid,grid),np.uint8)
    data=rasterize(layers,out_shape=(width*2,width*2),dtype=np.uint8,fill=0,transform=Affine(dist/2,0,bounds[0],0,dist/2,bounds[1]))
    return data.reshape(width,2,width,2).mean((1,3)).astype(np.uint8)

def shade(elevations,meters,z):
    alt = np.where(elevations<0,elevations*.085,elevations)
    light = np.zeros_like(alt)
    for scale,gain,mix in [(.55,3.8,.54),(1.6,5.5,.28),(4.8,7,.18)]:
        smooth=gaussian_filter(alt,scale)
        dy,dx=np.gradient(smooth*(gain/meters))
        n2=dx*dx+dy*dy
        diffuse=(.57*dx+.53*dy+.63)/np.sqrt(1+n2)
        light+=(diffuse-.63)*mix
    focus=(alt-gaussian_filter(alt,3.1))/meters
    small=alt-gaussian_filter(alt,1)
    return np.clip(135+light*147+np.clip(focus,-1,1)*43+np.clip(small/meters,-.4,.4)*87,9,250)

def pack(z,x,y,write=True):
    path=out/f'terrain/{z}/{x}-{y}.dat'
    step=2**(8-z)
    left,right=(x*size-pad)*step, ((x+1)*size+pad)*step
    top,bottom=(y*size-pad)*step, ((y+1)*size+pad)*step
    ground=coverage((left,top,right,bottom),step)
    if z>6 and not np.any(ground==255):return False
    alt=height_map(z,x,y)
    latitude=to_ll(left,(top+bottom)/2)[1]
    meters=611.496*step*math.cos(math.radians(latitude))
    light=shade(alt,meters,z)
    dist=distance_transform_edt(ground==0) if np.any(ground) else np.full(ground.shape,32)
    shore=65*np.minimum(1,dist/13)+190*np.sqrt(np.clip(-alt/8000,0,1))
    rise=np.sqrt(np.clip(alt/4096,0,1))*255
    raw=np.stack((rise,light,shore,ground),axis=0).astype(np.uint8)
    margin=pad-1
    raw=raw[:,margin:-margin,margin:-margin]
    if write:
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(zlib.compress(raw.tobytes(),6))
    return True

def build(levels):
    index=out/'terrain.json'
    catalog=json.loads(index.read_bytes()) if index.exists() else {}
    for z in levels:
        if z==6:ids=[(x,y) for x in range(26,30) for y in range(11,15)]
        else:ids=sorted(cover(land,size*2**(8-z),2))
        print(z,len(ids),'candidate tiles')
        got=[]
        for i,(x,y) in enumerate(ids):
            if pack(z,x,y):got.append([x,y])
            if (i+1)%48==0:print(z,i+1)
        catalog[str(z)]=got
        save('terrain.json',catalog)
        print(z,len(got),sum((out/f'terrain/{z}/{x}-{y}.dat').stat().st_size for x,y in got)//1024,'KiB')
if __name__=='__main__':
    build([int(n) for n in sys.argv[1:] if n.isdigit()] or [6,8,10])
