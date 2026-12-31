"""ESA WorldCover 10 m 2021 v200, Japan. Reproject land classes for learning."""
import sys,warnings,math,time,json,requests,re,zlib
from pathlib import Path
from collections import defaultdict
import numpy as np
from coordinates import out,stash,save,sh,to_xy,to_ll
from sources import get
import rasterio

bucket='https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
folder=stash/'worldcover'
folder.mkdir(exist_ok=True)
def code(x,y):return f'ESA_WorldCover_10m_2021_v200_N{y}E{x:03d}_Map.tif'

def required():
    land=sh.from_wkb((stash/'coast.wkb').read_bytes())
    return [(x,y)for y in range(18,48,3)for x in range(120,156,3)if sh.intersects(land,sh.box(*to_xy(x,y+3),*to_xy(x+3,y)))]

def fetch():
    keys=required()
    missing=[]
    for n,(x,y) in enumerate(sorted(keys,key=lambda k:abs(k[0]-137)+abs(k[1]-35)),1):
        name=code(x,y)
        url=bucket+name
        r=get(('worldcover/'+name,url))
        if not r:
            missing.append(name)
            continue
        try:
            with rasterio.open(r)as ds:
                assert ds.shape==(36000,36000) and ds.count==1 and abs(ds.bounds.left-x)<.01
                ds.read(1,window=rasterio.windows.Window(35744,35744,256,256))
                print(n,'/',len(keys),name,r.stat().st_size,ds.overviews(1),flush=True)
        except Exception as error:
            print(str(error)[:120])
            r.replace(r.with_suffix('.partial.tif'))
            missing.append(name)
    if missing:print('missing',missing)

ids=(10,20,30,40,50,60,70,80,90,95,100)
# Class intervals for the ink map; retain all eleven classes in numeric profiles.
mixes=((10,95),(20,30,100),(40,),(50,),(60,70),(80,),(90,))
def samples():
    from rasterio.features import rasterize
    from rasterio.windows import Window
    from coordinates import layers
    from cities import municipal
    raw,fields=layers('n03/N03-20260101.shp')
    codes=fields['N03_007']
    places=list(municipal())
    index={v['cid']:i for i,v in enumerate(places,1)}
    keep=np.flatnonzero(np.isin(codes,list(index)))
    geoms=raw[keep]
    keys=np.array([index[c]for c in codes[keep]])
    tree=sh.STRtree(geoms)
    lookup=np.zeros(256,np.uint16)
    for i,k in enumerate(ids,1):lookup[k]=i
    pixels=np.zeros((len(index)+1,len(ids)+1),np.float64)
    stride=len(ids)+1
    for x,y in required():
        path=folder/code(x,y)
        if not path.exists():continue
        result=folder/f'{x}-{y}.npy'
        if result.exists():
            pixels+=np.load(result)
            continue
        counts=np.zeros_like(pixels)
        with rasterio.open(path)as ds:
            for row in range(0,36000,1800):
                for column in range(0,36000,6000):
                    win=Window(column,row,6000,1800)
                    boxes=tree.query(sh.box(*ds.window_bounds(win)),predicate='intersects')
                    if not boxes.size:continue
                    mask=rasterize(((geoms[k],keys[k])for k in boxes),out_shape=(1800,6000),
                                   transform=ds.window_transform(win),dtype=np.uint16)
                    if not mask.any():continue
                    classes=ds.read(1,window=win)
                    mask*=stride
                    mask+=lookup[classes]
                    for start in range(0,1800,300):
                        middle=y+3-(row+start+150)/12000
                        cell_area=math.cos(math.radians(middle))*(111195/12000)**2
                        sums=np.bincount(mask[start:start+300].ravel(),minlength=counts.size)
                        counts+=sums.reshape(counts.shape)*cell_area
        np.save(result,counts)
        print(result.stem,round(counts[1:,1:].sum()/1e6),'km²')
        pixels+=counts
    results={k:pixels[i,1:]for k,i in index.items()}
    city={(c['pref'],c['city']):c['cid']for c in places}
    for c in places:
        if ' ' in c['city']:
            capital=city[(c['pref'],c['city'].split(' ')[0])]
            results[capital]+=results[c['cid']]
    missing=[k for k,v in results.items() if v.sum()<50000]
    print('no surface',missing)
    def ratios(v):
        p=v*1000/v.sum()
        a=np.floor(p).astype(int)
        a[np.argsort(a-p)[:1000-a.sum()]]+=1
        return a.tolist()
    profiles={k:ratios(v)for k,v in results.items()if k not in missing}
    assert all(sum(v)==1000 for v in profiles.values())
    for k in ('01633','01100','13104','13101','26100','47381','13421'):print(k,profiles.get(k))
    for pref in range(1,48):
        prefix=f'{pref:02d}'
        save('biomes/'+prefix+'.json',{k:v for k,v in profiles.items()if k[:2]==prefix})

def inks():
    from scipy.ndimage import map_coordinates,uniform_filter
    from functools import lru_cache
    table=np.zeros(256,np.uint8)
    for i,values in enumerate(mixes,1):table[list(values)]=i
    for x,y in required():
        p=folder/code(x,y)
        out_file=folder/f'ink-{x}-{y}.npy'
        if not p.exists() or out_file.exists():continue
        with rasterio.open(p)as ds:
            samples=table[ds.read(1,out_shape=(9000,9000))].reshape(3000,3,3000,3)
            values=np.stack([np.sum(samples==k,axis=(1,3),dtype=np.uint8) for k in range(1,8)])
        np.save(out_file,values)
        print(out_file.name)
    @lru_cache(maxsize=6)
    def ink(x,y,size):
        path=folder/f'ink-{x}-{y}.npy'
        if not path.exists():return
        data=np.load(path)
        if size==1:return data*24
        return uniform_filter(data*24,(1,size,size),mode='nearest')
    manifest=json.loads((out/'terrain.json').read_bytes())
    for z,tiles in manifest.items():
        if int(z)>10:continue
        step=2**(8-int(z))
        destination=out/'cover'/z
        destination.mkdir(exist_ok=True,parents=True)
        delta=np.arange(514)-.5
        for a,b in sorted(tiles):
            lon=(a*512+delta)*step*360/65536-180
            lat=np.rad2deg(np.arctan(np.sinh(np.pi*(1-2*(b*512+delta)*step/65536))))
            weights=np.zeros((7,514,514),np.uint8)
            for x in np.unique(lon.astype(int)//3*3):
                for y in np.unique(lat.astype(int)//3*3):
                    data=ink(x,y,{'6':20,'8':5,'10':1}[z])
                    if data is None:continue
                    u,v=(lon-x)*1000-.5,(y+3-lat)*1000-.5
                    i=np.where((u>=-.5)&(u<2999.5))[0]
                    j=np.where((v>=-.5)&(v<2999.5))[0]
                    rows,cols=np.meshgrid(v[j],u[i],indexing='ij')
                    for k in range(7):
                        weights[k][np.ix_(j,i)]=map_coordinates(data[k],(rows,cols),order=1,mode='nearest')
            # Land/sea outlines come from the survey. Avoid diluting coast settlements with ocean.
            weights[5][np.any(weights[[0,1,2,3,4,6]],axis=0)]=0
            first=weights.argmax(axis=0,keepdims=True)
            f=np.take_along_axis(weights,first,axis=0)[0].astype(float)
            np.put_along_axis(weights,first,0,axis=0)
            second=weights.argmax(axis=0,keepdims=True)
            s=np.take_along_axis(weights,second,axis=0)[0].astype(float)
            fraction=np.rint(6*s/np.maximum(f+s,1)).astype(np.uint8)
            packed=((1+first[0])*32+np.where(fraction>0,(second[0]+1)*4+fraction,0)).astype(np.uint8)
            packed[f==0]=0
            (destination/f'{a}-{b}.dat').write_bytes(zlib.compress(packed.tobytes(),8))
        ink.cache_clear()
        print(z,len(tiles),'tiles',sum(p.stat().st_size for p in destination.glob('*.dat'))//1024,'KiB')

if __name__=='__main__':
    if 'get'in sys.argv:fetch()
    if 'profiles'in sys.argv:samples()
    if 'inks'in sys.argv:inks()
