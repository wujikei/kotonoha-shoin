"""Tile the OSM-derived database separately. WU is 1/65536 of Mercator world width."""
import io, struct, time, zlib, sys, concurrent.futures as futures
from collections import defaultdict
from coordinates import *
from street_source import folder,outfile,record,date

root=out/'streets'
sizes=[64,32,8,4]
units=[512,1024,2048,4096]
chunk=128

def batches(path):
    with path.open('rb',buffering=4*1024**2) as f:
        while True:
            tags=[]
            lines=[]
            for _ in range(55000):
                raw=f.read(record.size)
                if not raw:break
                k,h,b,n=record.unpack(raw)
                tags.append([k,h,b])
                lines.append(f.read(n))
            if not tags:break
            yield np.array(tags,dtype=np.int16),project(sh.from_wkb(lines))

def subdivide(tier,tags,lines):
    span=sizes[tier]
    bounds=sh.bounds(lines)/span
    minimum=np.floor(bounds[:,:2]).astype('i')
    maximum=np.floor(bounds[:,2:]).astype('i')
    inside=(minimum==maximum).all(axis=1)
    if tier==3:
        # Do not cut ordinary roofs and walls at the tile seams.
        inside|=(bounds[:,2:]-bounds[:,:2]).max(axis=1)<.28
    yield ((bounds[inside,:2]+bounds[inside,2:])*.5).astype('i'),tags[inside],lines[inside]
    if inside.all():return
    lo,hi=minimum[~inside],maximum[~inside]
    shapes,labels=lines[~inside],tags[~inside]
    areas=(labels[:,0]&63)>=20
    if areas.any():
        p,idx=sh.get_coordinates(shapes[areas],return_index=True)
        shapes[areas]=sh.polygons(sh.linearrings(p,indices=idx))
    dims=hi-lo+1
    count=dims[:,0]*dims[:,1]
    if np.max(count)>250000:raise ValueError('invalid source bounds')
    i=np.repeat(np.arange(len(shapes)),count)
    offset=np.arange(count.sum())-np.repeat(count.cumsum()-count,count)
    cell=lo[i]+np.array([offset%dims[i,0],offset//dims[i,0]]).T
    crossed=shapes[i]
    pts,source=sh.get_coordinates(crossed,return_index=True)
    sh.set_coordinates(crossed,pts-cell[source]*span)
    clipped=sh.clip_by_rect(crossed,0,0,span,span)
    pts,source=sh.get_coordinates(clipped,return_index=True)
    sh.set_coordinates(clipped,pts+cell[source]*span)
    parts,parent=sh.get_parts(clipped,return_index=True)
    ok=(~sh.is_empty(parts))&np.isin(sh.get_type_id(parts),[1,3])
    part,src=parts[ok],parent[ok]
    poly=sh.get_type_id(part)==3
    if poly.any():part[poly]=sh.get_exterior_ring(part[poly])
    if len(src):yield cell[src],labels[i[src]],part

def encode(tier,cells,tags,lines):
    if not len(lines):return
    span=sizes[tier]
    n=chunk//span
    x,y=cells.T
    bundle=(x//n)*512+y//n
    key=bundle*(n*n)+(y%n)*n+(x%n)
    order=np.argsort(key,kind='stable')
    key=key[order]
    cells,tags,lines=cells[order],tags[order],lines[order]
    lengths=sh.get_num_coordinates(lines)
    if np.max(lengths)>32767:raise ValueError('record too long')
    starts=np.cumsum(lengths+2)-lengths-2
    coords,idx=sh.get_coordinates(lines,return_index=True)
    values=np.rint((coords-(cells[idx]+.5)*span)*units[tier]).astype('i')
    if np.abs(values).max()>32767:raise ValueError('overflow')
    # Intra-way deltas (modulo 2^16); headers stay self-contained.
    values[1:]-=values[:-1].copy()*(idx[1:]==idx[:-1])[:,None]
    rows=np.empty((len(coords)+2*len(lines),2),dtype='<i2')
    rows[starts,0]=lengths
    rows[starts,1]=tags[:,0]
    rows[starts+1]=tags[:,1:]
    rows[np.arange(len(coords))+idx*2+2]=values
    first=np.flatnonzero(np.r_[True,key[1:]!=key[:-1]])
    start=starts[first]*4
    yield rows,key[first],start,np.diff(np.r_[start,rows.nbytes])

def split(tier):
    scratch=folder/f'merge-{tier}'
    count=0
    begin=time.monotonic()
    with scratch.with_suffix('.bin').open('wb') as data, scratch.with_suffix('.idx').open('wb') as index:
        for j,(tags,lines) in enumerate(batches(outfile/f'{tier}.dat')):
            for cells,info,parts in subdivide(tier,tags,lines):
                for rows,key,start,size in encode(tier,cells,info,parts):
                    entries=np.column_stack([key,start+data.tell(),size]).astype('<i8')
                    index.write(entries.tobytes())
                    data.write(rows.tobytes())
            count+=len(lines)
            if j%50==0:print('split',tier,count,data.tell(),round(time.monotonic()-begin),'s')
    print('done split',tier,count,round(time.monotonic()-begin),'s')

def pack(tier):
    scratch=folder/f'merge-{tier}'
    dest=root/str(tier)
    dest.mkdir(exist_ok=True,parents=True)
    index=np.fromfile(scratch.with_suffix('.idx'),'<i8').reshape(-1,3)
    if not len(index):return {}
    keys,pos,sz=index[np.argsort(index[:,0],kind='stable')].T
    data=np.memmap(scratch.with_suffix('.bin'),mode='r',dtype='u1')
    n=chunk//sizes[tier]
    groups=keys//(n*n)
    start=np.r_[0,1+np.flatnonzero(groups[1:]!=groups[:-1]),len(keys)]
    def bundle(i):
        first,last=start[i:i+2]
        group=int(groups[first])
        files=defaultdict(list)
        for k in range(first,last):
            files[keys[k]%(n*n)].append(memoryview(data[pos[k]:pos[k]+sz[k]]))
        result=io.BytesIO()
        result.write(b'\0'*(4*(n*n+1)))
        head=[]
        for t in range(n*n):
            head.append(result.tell())
            if t in files:result.write(zlib.compress(b''.join(files[t]),7))
        size=result.tell()
        result.seek(0)
        result.write(struct.pack(f'<{n*n+1}I',*head,size))
        path=dest/f'{group}.dat'
        path.with_suffix('.tmp').write_bytes(result.getbuffer())
        for attempt in range(12):
            try:
                path.with_suffix('.tmp').replace(path)
                break
            except PermissionError:
                if attempt==11:raise
                time.sleep(.045*(attempt+1))
        return group,size
    begin=time.monotonic()
    with futures.ThreadPoolExecutor(max_workers=5) as pool:
        results=dict(pool.map(bundle,range(len(start)-1)))
    print('packed',tier,len(results),sum(results.values()),'bytes',round(time.monotonic()-begin),'s')
    return results

def main(tiers):
    path=root/'index.json'
    manifest=json.loads(path.read_bytes()) if path.exists() else dict(date=date,tiers=[{} for i in sizes])
    assert manifest['date']==date
    for tier in tiers:
        if 'pack' not in sys.argv:split(tier)
        manifest['tiers'][tier]=pack(tier)
        save('streets/index.json',manifest)

if __name__=='__main__':main([int(i) for i in sys.argv[1:] if i.isnumeric()] or range(4))
