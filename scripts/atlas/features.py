"""Index features by geographic position, never by overlapping historical identifiers."""
import json,re,time,sys
from zipfile import ZipFile
from collections import defaultdict,Counter
import numpy as np, shapely as sh
from scipy.spatial import cKDTree
from coordinates import *
from directory import doc
from boundaries import polygons
from cities import municipal
from archive import pack_ring,shape

class Locator:
    def __init__(self):
        self.codes,groups=polygons()
        parts,self.municipality=sh.get_parts(groups,return_index=True)
        self.index=sh.STRtree(parts)
        self.cities=list(municipal())
        self.positions=np.array([to_xy(float(c['lng']),float(c['lat'])) for c in self.cities])
        self.closest=cKDTree(self.positions)
        self.centers={c['cid']:np.array(p) for c,p in zip(self.cities,self.positions)}

    def locate(self,lnglat):
        xy=np.array(projection(*np.array(lnglat).T)).T
        pts=sh.points(xy)
        matches=self.index.query(pts,predicate='covered_by')
        code=np.full(len(pts),'',dtype='U5')
        code[matches[0]]=np.array(self.codes)[self.municipality[matches[1]]]
        missing=code==''
        if missing.any():
            pair=self.index.nearest(pts[missing])
            code[missing]=np.array(self.codes)[self.municipality[pair]]
        return code.tolist(),missing

def heritage(geo):
    for name,which in [('sites','nrct-poi.csv'),('old','nrct.csv')]:
        rows=[r for r in readcsv(which) if r['緯度'] and r['経度']]
        coords=[(float(r['経度']),float(r['緯度'])) for r in rows]
        towns,missing=geo.locate(coords)
        print(name,len(rows),'offshore',missing.sum())
        points=[]
        for r,(lng,lat),town in zip(rows,coords,towns):
            if name=='sites':
                label=r['分類3'] or r['分類2']
                info=r['住所']
                rank=25 if label in ['城跡','古墳','建築物・住宅'] else 39
            else:
                label='旧地名'
                info=r['出典住所']
                rank=28
            points.append([r['id'],r['名称'],lng,lat,town,label,r['読み'],info,rank])
        emit(name,points)

def emit(name,points):
    assert len({p[0]for p in points})==len(points),name
    assert all(p[1]for p in points),name
    by_pid=defaultdict(list)
    for p in points:by_pid[p[4][:2]].append(p)
    print(name,'mapped',len(points),'localities',len({p[4]for p in points}))
    overview=[]
    for n in range(1,48):
        part=by_pid[f'{n:02d}']
        part=sorted(part,key=lambda x:x[8])
        save(f'{name}/{n:02d}.json',part)
        if not part:continue
        sites=np.array([to_xy(p[2],p[3])for p in part])
        sample=[0]
        distance=np.full(len(part),np.inf)
        for _ in range(min(21,len(part)-1)):
            distance=np.minimum(distance,((sites-sites[sample[-1]])**2).sum(axis=1))
            scores=distance/(np.array([p[8]+12 for p in part],dtype=float)**1.7)
            j=int(np.argmax(scores))
            if distance[j]<1:break
            sample.append(j)
        overview.extend(part[k]for k in sample)
    save(f'overview/{name}.json',sorted(overview,key=lambda p:p[8]))

def mountains(geo):
    special={'やくらいさん':'薬萊山','ざおうざん（びょうぶだけ）':'蔵王山（屏風岳）',
             'えぶりさしだけ':'朳差岳','ひうちがたけ（しばやすぐら）':'燧ヶ岳（柴安嵓）','びょうぶざん':'屏風山'}
    points=[]
    for i,td in enumerate(doc('peaks3d.html').xpath('//td[@class="kana"]'),1):
        tr=td.getparent()
        kana=td.xpath('small')[0].text_content().strip()
        a=td.xpath('a')[0]
        name=special.get(kana,a.text_content().strip())
        lat,lng=map(float,re.search(r'#\d+(?:/|&latlat=)([\d.]+)/([\d.]+)',a.get('href')).groups())
        elev=int(re.search(r'\d+',tr[3].text_content().replace(',','')).group())
        note=' ・ '.join(k.text_content().strip() for k in [tr[1],tr[2]] if k.text_content().strip())
        rank=0 if any(name.startswith(t) for t in '富士山 岩手山 阿蘇山 白山 桜島 石鎚山 立山 大山 大雪山 筑波山 八甲田山 蔵王山 磐梯山 剣山 雲仙岳 開聞岳 御嶽山 槍ヶ岳 鳥海山'.split()) else int(44-elev/105)
        points.append(['m'+str(i),name,round(lng,6),round(lat,6),'',str(elev)+' m',kana,note,rank])
    print('peaks',len(points),max(points,key=lambda k:int(k[5].split()[0]))[:7])
    g,f=layers('lakes-jp.zip',encoding='cp932')
    water=project(g)
    for i,geom in enumerate(water):
        title=f['W09_001'][i]
        if not title or title in ['不明','無名','名称不明']:continue
        ll=to_ll(*geom.representative_point().coords[0])
        rank=max(0,round(28-5*np.log10(geom.area)))
        points.append(['l'+str(i),title,round(ll[0],6),round(ll[1],6),'','湖沼・貯水池','','',rank])
    towns,_=geo.locate([p[2:4] for p in points])
    for t,p in zip(towns,points):p[4]=t
    emit('nature',points)
    save('lakes.json',[[str(i),f['W09_001'][i] or '',shape(sh.simplify(g,.035))] for i,g in enumerate(water) if g.area>1.5])

def rail(geo,readings):
    def layer(name):
        f='/vsizip/'+(stash/'railway.zip').resolve().as_posix()+'/N02-25_GML/UTF-8/N02-25_'+name+'.shp'
        header,_,geom,val=read(f,encoding='UTF-8')
        return sh.from_wkb(geom),dict(zip(header['fields'],val))
    tracks,f=layer('RailroadSection')
    groups=defaultdict(list)
    fast=defaultdict(list)
    for i,g in enumerate(project(tracks)):
        label=f['N02_003'][i]
        cat=0 if '新幹線' in label else 1 if '旅客鉄道' in f['N02_004'][i] else 2
        groups[(label,cat)].append(g)
        if cat==0:fast[label].append(g)
    rail=list()
    for (label,cat),lines in groups.items():
        merged=sh.line_merge(sh.MultiLineString(lines))
        packed=[]
        for l in sh.get_parts(sh.simplify(merged,.026)):
            if l.length<.05:continue
            path=pack_ring(sh.get_coordinates(l))
            if len(path)>2:packed.append(path)
        if packed:rail.append([label,cat,packed])
    save('rail.json',rail)
    print('rail',len(rail),'lines',len(tracks),'sections',len(fast),'shinkansen')
    sts,f=layer('Station')
    collected=defaultdict(list)
    for i in range(len(sts)):
        collected[(f['N02_005'][i],f['N02_005g'][i])].append(i)
    stations=[]
    for (name,code),idx in collected.items():
        x,y=sh.get_coordinates(sh.centroid(sts[idx])).mean(0)
        lines=list(dict.fromkeys(f['N02_003'][i] for i in idx))
        operators=list(dict.fromkeys(f['N02_004'][i] for i in idx))
        rank=0 if any('新幹線'in l for l in lines) else max(1,37-7*len(lines))
        kana=readings.get(name,'')
        stations.append(['s'+code+'-'+str(idx[0]),name,round(float(x),6),round(float(y),6),'','・'.join(lines),kana,'・'.join(operators),rank])
    towns,missing=geo.locate([p[2:4]for p in stations])
    for t,p in zip(towns,stations):p[4]=t
    print('stations',len(stations),'outside',missing.sum(),'readings',sum(bool(p[6]) for p in stations))
    emit('stations',stations)

def geo3x3(code):
    lon=0 if code[0]=='E' else -180
    lat=-90
    step=180
    for digit in code[1:]:
        n=int(digit)-1
        step/=3
        lon+=n%3*step
        lat+=n//3*step
    return round(lon+step/2,6),round(lat+step/2,6)

def photos(geo):
    records=[r for r in readcsv('find47.csv') if any((out/f"photo/{r['id']}.{suffix}").is_file() for suffix in ('jpg','png'))]
    assert records
    # The source pins mark prefectural offices (#196) and an upstream reservoir (#4264), not the subjects.
    subjects={
        '196':(139.90589,37.27369),
        '4264':(135.270000,34.876100),  # Sengari Dam: https://dambinran.damnet.or.jp/dams/japan/1467/
    }
    coords=[subjects.get(r['id'],geo3x3(r['Geo3x3'])) for r in records]
    duplicates=Counter(coords)
    towns,off=geo.locate(coords)
    print('near coast',off.sum())
    spots=[]
    mismatches=[]
    for row,(lng,lat),cid in zip(records,coords,towns):
        source=row['pref_code'].zfill(2)
        if cid[:2]!=source:
            mismatches.append([row['id'],row['title'],source,cid,lng,lat])
        camera=row.get('camera') or ''
        fmt='png' if (out/f"photo/{row['id']}.png").exists() else 'jpg'
        date=row.get('date_shot') or ''
        rank=5 if row['award'] else 25
        detail=row['pref']
        if row['id'] in subjects:detail+=' · 景点位置'
        elif duplicates[lng,lat]>=3:detail+=' · 资料共用位置'
        spots.append([row['id'],row['title'].strip(),lng,lat,cid,row['author'],row['code'],detail,rank,date,camera,fmt])
    print('positions across prefecture',len(mismatches))
    (stash/'photo-notes.json').write_text(json.dumps(mismatches,ensure_ascii=False,indent=1),'utf8')
    emit('pictures',spots)

if __name__=='__main__':
    geo=Locator()
    tasks=sys.argv[1:] or ['nature','heritage','rail','photos']
    if 'nature'in tasks:mountains(geo)
    if 'heritage'in tasks:heritage(geo)
    if 'rail'in tasks:rail(geo,{})
    if 'photos'in tasks:photos(geo)
