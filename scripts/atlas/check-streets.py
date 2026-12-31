"""Audit every byte-range address, delta packet and venue reference after tiling."""
from pathlib import Path
from collections import Counter
import json,struct,zlib

out=Path('public/atlas')
root=out/'streets'
manifest=json.loads((root/'index.json').read_bytes())
areas={r[0]for r in json.loads((out/'gazetteer.json').read_bytes())['places']}
tags=json.loads(Path('src/data/venueTypes.json').read_bytes())
seen=set()
places=set()
kinds=set()
for file in (out/'venues').glob('??.json'):
    for k,name,x,y,cid,word,reading,kind,rank in json.loads(file.read_bytes()):
        assert k not in seen and k[0] in 'nw' and k[1:].isnumeric() and name and cid in areas and cid.startswith(file.stem)
        assert 122<=x<155 and 20<=y<46.1 and word==tags[kind][0] and rank==tags[kind][4]
        seen.add(k)
        places.add(cid)
        kinds.add(kind)
assert set(tags)==kinds
assert len(seen)==len(json.loads(zlib.decompress((out/'lookup/venues.dat').read_bytes())))
print('places',len(seen),'localities',len(places),'classes',len(tags),flush=True)
head=struct.Struct('<hhhh')
for i,index in enumerate(manifest['tiers']):
    directory=root/str(i)
    assert set(index)=={p.stem for p in directory.glob('*.dat')}
    n=[2,4,16,32][i]
    packing=struct.Struct(f'<{n*n+1}I')
    stats=Counter()
    for key,size in index.items():
        data=(directory/(key+'.dat')).read_bytes()
        offsets=packing.unpack_from(data)
        assert size==len(data)==offsets[-1] and offsets[0]==packing.size
        for start,end in zip(offsets,offsets[1:]):
            assert start<=end
            if end==start:continue
            stats['max tile']=max(end-start,stats['max tile'])
            stats['tiles']+=1
            raw=zlib.decompress(data[start:end])
            pos=count=measured=levels=0
            while pos<len(raw):
                length,tag,h,base=head.unpack_from(raw,pos)
                assert length>1 and (tag&63) in ({1,2,3,4},{5,6,11,12,14,15,16,17},
                    {7,8,9,10,13,20,21,22,23,24,25},{31,32,33})[i]
                assert base==0 or base<abs(h)
                measured+=h>0
                levels+=h<0
                pos+=length*4+8
                count+=1
            assert pos==len(raw)
            stats.update({'parts':count,'by height':measured,'by floors':levels})
    print(i,len(index),sum(index.values()),stats,flush=True)
