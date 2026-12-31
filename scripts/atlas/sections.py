"""Sample a constant-latitude transect through each gazetteer point. Distances are approximate."""
import math
import numpy as np
from collections import defaultdict
from relief import read_height
from coordinates import to_xy, save
from cities import municipal

def transect(lon,lat):
    x,y=to_xy(lon,lat)
    m=611.496*math.cos(math.radians(lat))
    a=np.linspace(x-32000/m,x+32000/m,257)*4-.5
    b=y*4-.5
    data=[]
    for u in a:
        x0=int(u)
        y0=int(b)
        def sample(i,j):return float(read_height(10,i//256,j//256)[j%256,i%256])
        def row(j):return sample(x0,j)*(x0+1-u)+sample(x0+1,j)*(u-x0)
        elev=row(y0)*(y0+1-b)+row(y0+1)*(b-y0)
        data.append(round(elev))
    return data

groups=defaultdict(dict)
for c in municipal():
    cid=c['cid']
    groups[cid[:2]][cid]=transect(float(c['lng']),float(c['lat']))
for pid,data in groups.items():
    save(f'section/{pid}.json',data)
print('sections',sum(len(v) for v in groups.values()))
for k in ['01100','07362','13104','19202','26100','47201','46304']:
    a=groups[k[:2]].get(k)
    if a:print(k,a[128],min(a),max(a))
