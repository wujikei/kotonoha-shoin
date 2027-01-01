"""Make a parallel first draw from whole footprints on both sides of a tile seam."""
import argparse
import json
import struct
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'android'))
from neighborhoods import PUBLIC, SOURCE, cut, windows

def arrival(source,output,radius):
    files=defaultdict(bytearray)
    index=json.loads((SOURCE / 'index.json').read_bytes())['tiers'][3]
    table=struct.Struct('<1025I')
    for bundle,cells in windows(3,radius).items():
        if str(bundle) not in index:
            continue
        raw=(source/'3'/f'{bundle}.dat').read_bytes()
        assert len(raw)==index[str(bundle)]
        offsets=table.unpack_from(raw)
        for cell,boxes in cells.items():
            tile=raw[offsets[cell]:offsets[cell+1]]
            if not tile:
                continue
            x,y=bundle//512*32+cell%32,bundle%512*32+cell//32
            for box in boxes:
                payload=cut(tile,[box],set())
                if payload:
                    data=files[box[-1]]
                    data.extend(struct.pack('<HHI',x,y,len(payload)))
                    data.extend(payload)
    output.mkdir(exist_ok=True,parents=True)
    places=json.loads((PUBLIC/'atlas/gazetteer.json').read_bytes())['places']
    for code,*_ in places:
        (output/f'{code}.dat').write_bytes(b'KTA1'+files.get(code,b''))
    print(f'{radius} m: {len(files)} of {len(places)} places with buildings, {sum(map(len,files.values())):,} bytes')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=Path,default=SOURCE)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--radius',type=int,default=580)
    args=parser.parse_args()
    arrival(args.source,args.output,args.radius)
