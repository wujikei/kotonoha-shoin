"""Japanese calendar days when geocentric apparent solar longitude reaches successive 5° boundaries."""
from datetime import date, timedelta
import json
from pathlib import Path
import numpy as np
from skyfield.api import load, load_file
from skyfield.framelib import ecliptic_frame
from sources import stash,get

start,stop=1999,2101
name='de440s.bsp'
if not (stash/name).exists():
    get((name,'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp'))
eph=load_file(str(stash/name))
ts=load.timescale()
sun,earth=eph['sun'],eph['earth']

def year(y):
    steps=np.arange(72)
    epoch=ts.utc(y,2,4,3)+steps*(365.2422/72)
    for _ in range(6):
        angle=earth.at(epoch).observe(sun).apparent().frame_latlon(ecliptic_frame)[1].degrees
        diff=(315+steps*5-angle+180)%360-180
        epoch=epoch+diff*(365.2422/360)
    assert abs(diff).max()<0.0000008
    return [(t+timedelta(hours=9)).date() for t in epoch.utc_datetime()]

if __name__=='__main__':
    days=[d for y in range(start,stop+1)for d in year(y)]
    assert set((e-d).days for d,e in zip(days,days[1:]))<={4,5,6}
    for y in (2025,2026,2027):
        print(y,*[d.isoformat()[5:] for d in days[::3] if d.year==y])
    data={'year':start,'days':[(d-date(1970,1,1)).days for d in days]}
    Path('src/data/solar.json').write_text(json.dumps(data,separators=(',',':')),encoding='utf8')
