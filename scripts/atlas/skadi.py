"""Terrain Tiles HGT sample grid for the detailed local relief."""
import functools,gzip,sys,json,zlib
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates
from sources import stash,get
from coordinates import out,np,to_ll,to_xy

folder=stash/'skadi'
def block(x,y):
    return f'N{y:02}E{x:03}.hgt.gz'

def required():
    source=json.loads((out/'terrain.json').read_bytes())
    ids=set()
    for x,y in source['10']:
        w,n=to_ll(x*128-2,y*128-2)
        e,s=to_ll(x*128+130,y*128+130)
        ids.update((i,j)for i in range(int(w),int(e)+1)for j in range(int(s),int(n)+1))
    return sorted(ids)

def request(pair):
    x,y=pair
    key=block(x,y)
    url=f'https://s3.amazonaws.com/elevation-tiles-prod/skadi/N{y:02}/'+key
    for retry in range(3):
        f=get(('skadi/'+key,url))
        if not f:return False
        try:
            with gzip.open(f,'rb')as stream:
                if len(stream.read())==3601*3601*2:return True
        except (OSError,EOFError,zlib.error):pass
        f.replace(f.with_suffix('.incomplete'))
    return False

@functools.lru_cache(maxsize=15)
def read(x,y):
    path=folder/block(x,y)
    if not path.exists():return
    with gzip.open(path,'rb')as stream:
        data=np.frombuffer(stream.read(),'>i2').reshape(3601,3601)
    return data.astype(np.float32)

def sample(x,y,padding,size=1024):
    delta=np.arange(size+padding*2)+.5-padding
    lon=(x*size+delta)*360/1048576-180
    lat=np.rad2deg(np.arctan(np.sinh(np.pi*(1-2*(y*size+delta)/1048576))))
    values=np.full((len(delta),len(delta)),np.nan,dtype=np.float32)
    for a in range(int(lon[0]),int(lon[-1])+1):
        cols=np.flatnonzero((lon>=a)&(lon<a+1))
        for b in range(int(lat[-1]),int(lat[0])+1):
            rows=np.flatnonzero((lat>=b)&(lat<b+1))
            terrain=read(a,b)
            if terrain is None:continue
            u,v=np.meshgrid((lon[cols]-a)*3600,(b+1-lat[rows])*3600)
            values[np.ix_(rows,cols)]=map_coordinates(terrain,(v,u),order=1,mode='nearest')
    return values

if __name__=='__main__':
    pairs=required()
    print('needed',len(pairs),flush=True)
    missing=[]
    if 'check'in sys.argv:
        print('missing',[block(*k)for k in pairs if not (folder/block(*k)).exists()])
        for lon,lat in [(138.7274,35.3606),(137.6478,36.2892),(139.7,35.69),(141.355,43.06)]:
            x,y=to_xy(lon,lat)
            tx,ty=int(x//64),int(y//64)
            data=sample(tx,ty,18)
            print(lon,lat,round(data[18+int(y%64*16),18+int(x%64*16)]),np.nanmin(data),np.nanmax(data))
    else:
        with ThreadPoolExecutor(3)as pool:
            for j,ok in enumerate(pool.map(request,pairs)):
                if not ok:missing.append(pairs[j])
                if j%12==11:print(j+1,flush=True)
        print('missing',missing,flush=True)
