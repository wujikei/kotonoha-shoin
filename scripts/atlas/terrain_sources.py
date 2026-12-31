import sys,time
from sources import stash, pull, get

years = ['19200101','19501001','19801001','20001001']
def history():
    for stamp in years:
        for pref in range(1,48):
            num = f'{pref:02d}'
            url=f'https://geoshape.ex.nii.ac.jp/city/topojson/{stamp}/{num}/{num}_city.i.topojson'
            name=f'archive/{stamp[:4]}/{num}.json'
            if (stash/name).exists(): continue
            get((name,url))
            if pref%10==0:print(stamp,pref,flush=True)
            time.sleep(1.4)

def terrarium(z, idx):
    paths=[f'{z}/{x}/{y}.png' for x,y in sorted(idx)]
    pull({'dem/'+t:'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+t for t in paths},threads=4,period=60)

if __name__=='__main__':
    if 'base' in sys.argv:
        terrarium(8,[(x,y) for x in range(207,241) for y in range(87,121)])
    if 'years' in sys.argv:history()
    if 'detail' in sys.argv:
        from coordinates import detailed_tiles
        tiles=detailed_tiles()
        halo={(x+dx,y+dy) for x,y in tiles for dx in (-1,0,1) for dy in (-1,0,1)}
        print('detailed elevation',len(tiles),len(halo))
        terrarium(10,halo)
