"""Prepare 1 arc-second detail sheets. The manifest is written only when all three rasters agree."""
import functools,math,sys,time,zlib,json
import rasterio
from rasterio.windows import Window
from scipy.ndimage import map_coordinates,distance_transform_edt
from coordinates import out,stash,save,np,to_xy,to_ll
from relief import land,coverage,shade,read_height,pad
from skadi import sample
from worldcover import folder,code,mixes

size=1024
step=1/16
span=64
edge=size+2
width=size+2*pad
kinds=('terrain','lights','cover')
for key in kinds:(out/key/'12').mkdir(exist_ok=True,parents=True)
def path(key,x,y):
    return out/key/'12'/f'{x}-{y}.dat'

def store(key,x,y,data):
    assert data.dtype==np.uint8
    assert data.size==edge*edge*(4 if key=='terrain'else 1)
    target=path(key,x,y)
    temp=target.with_suffix('.tmp')
    temp.write_bytes(zlib.compress(data.tobytes(),5))
    temp.replace(target)

def terrain(x,y):
    dx=x*span-pad*step
    dy=y*span-pad*step
    outline=coverage((dx,dy,dx+width*step,dy+width*step),step,width)
    if not np.any(outline==255):return False
    alt=sample(x,y,pad)
    valid=np.isfinite(alt)&(alt>-500)
    delta=(np.arange(width)+.5-pad)*.25-.5+16
    u,v=np.meshgrid(delta,delta)
    cuts={-1:slice(-16,None),0:slice(None),1:slice(0,16)}
    near=np.block([[read_height(10,x+i,y+j)[cuts[j],cuts[i]] for i in cuts] for j in cuts])
    parent=map_coordinates(near,(v,u),order=1,mode='nearest')
    alt=np.where(valid,alt,parent)
    alt=np.where((outline<10)&(alt<1),np.minimum(parent,0),alt)
    if np.any(~valid&(outline==255)):
        print('uses parent',x,y,np.sum(~valid&(outline==255)),flush=True)
    meters=611.496*step*math.cos(math.radians(to_ll(dx,dy+width*step*.5)[1]))
    light=shade(alt,meters,12)
    distance=distance_transform_edt(outline==0) if np.any(outline) else np.full(alt.shape,32)
    shore=65*np.minimum(1,distance/13)+190*np.sqrt(np.clip(-alt/8000,0,1))
    channels=(np.sqrt(np.clip(alt/4096,0,1))*255,light,shore,outline)
    a=pad-1
    store('terrain',x,y,np.stack([v[a:-a,a:-a] for v in channels]).astype(np.uint8))
    return True

@functools.lru_cache(maxsize=6)
def opened(filename):
    if filename.exists():return rasterio.open(filename)

def lights(a,b,lon,lat):
    ds=opened(stash/'viirs-2016-D1.tif')
    u,v=(lon-90)*240-.5,(90-lat)*240-.5
    left,top=int(u.min()),int(v.min())
    width,height=int(u.max())+2-left,int(v.max())+2-top
    values=ds.read(1,window=Window(left,top,width,height))
    cols,rows=np.meshgrid(u-left,v-top)
    radiance=map_coordinates(values,(rows,cols),order=1,output=np.uint8)
    store('lights',a,b,radiance)

table=np.zeros(256,np.uint8)
for i,values in enumerate(mixes,1):table[list(values)]=i

def surface(a,b,lon,lat):
    weights=np.zeros((8,edge*edge),np.uint8)
    indices=np.arange(edge*edge)
    for x in np.unique(lon.astype(int)//3*3):
        for y in np.unique(lat.astype(int)//3*3):
            ds=opened(folder/code(x,y))
            if ds is None:continue
            u,v=(lon-x)*12000,(y+3-lat)*12000
            i=np.where((u>=0)&(u<36000))[0]
            j=np.where((v>=0)&(v<36000))[0]
            left,top=int(u[i[0]])-2,int(v[j[0]])-2
            w,h=int(u[i[-1]])+3-left,int(v[j[-1]])+3-top
            patch=table[ds.read(1,window=Window(left,top,w,h),boundless=True)]
            dest=(j[:,None]*edge+i[None,:]).ravel()
            for dy in (-1.,0.,1.):
                for dx in (-1.,0.,1.):
                    pick=patch[np.ix_((v[j]+dy-top).astype(int),(u[i]+dx-left).astype(int))]
                    weights[pick.ravel(),dest]+=1
    weights[0]=0
    weights[6,np.any(weights[[1,2,3,4,5,7]],axis=0)]=0
    main=weights.argmax(axis=0)
    f=weights[main,indices]
    weights[main,indices]=0
    second=weights.argmax(axis=0)
    s=weights[second,indices]
    fraction=np.rint(6*s/np.maximum(f+s,1)).astype(np.uint8)
    packed=(main*32+np.where(fraction,second*4+fraction,0)).astype(np.uint8)
    store('cover',a,b,packed)

def build():
    now=time.monotonic()
    selected=[k for k in kinds if k in sys.argv] or kinds
    parents=json.loads((out/'terrain.json').read_bytes())['10']
    keys=sorted((x*2+i,y*2+j) for x,y in parents for i in(0,1)for j in(0,1))
    if 'sample'in sys.argv:
        keys=sorted({(int(u//64),int(v//64)) for u,v in (to_xy(x,y) for x,y in
            [(139.7,35.69),(138.7274,35.3606),(131.0,31.0),(137.65,36.28),(141.35,43.06)])})
    delta=np.arange(edge)-.5
    print('candidates',len(keys),selected,flush=True)
    done=[]
    for n,(x,y)in enumerate(keys):
        todo=[k for k in selected if not path(k,x,y).exists()or 'redo'in sys.argv]
        if todo:
            if 'terrain'in todo:
                if not terrain(x,y):continue
            elif not path('terrain',x,y).exists():
                dx=x*span-pad*step
                dy=y*span-pad*step
                if not np.any(coverage((dx,dy,dx+width*step,dy+width*step),step,width)==255):continue
            lon=(x*size+delta)*360/1048576-180
            lat=np.rad2deg(np.arctan(np.sinh(np.pi*(1-2*(y*size+delta)/1048576))))
            if 'lights'in todo:lights(x,y,lon,lat)
            if 'cover'in todo:surface(x,y,lon,lat)
        if path('terrain',x,y).is_file():done.append([x,y])
        if n%40==1:print(n,round(time.monotonic()-now,1),'s',flush=True)
    print('complete',len(done),round(time.monotonic()-now),'s')
    if 'sample'not in sys.argv and ('publish'in sys.argv or selected==kinds):
        for k in kinds:
            for x,y in done:
                raw=zlib.decompress(path(k,x,y).read_bytes())
                assert len(raw)==edge**2*(4 if k=='terrain'else 1),(k,x,y)
        manifest=json.loads((out/'terrain.json').read_bytes())
        manifest['12']=done
        save('terrain.json',manifest)

if __name__=='__main__':build()
