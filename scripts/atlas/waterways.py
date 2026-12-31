"""国土数値情報 W05: derived river networks, separated from other layers for non-commercial use."""
from coordinates import *
from collections import defaultdict, Counter
from sources import get
import re,sys,time,zipfile

def acquire():
    site='https://nlftp.mlit.go.jp'
    listing=get(('waterways.html',site+'/ksj/jpgis/datalist/KsjTmplt-W05.html')).read_text('utf-8')
    paths={p[-6:-4]:p for p in set(re.findall(r'/ksj/jpgis/data/W05/[^\s"]+?\.zip',listing))}
    assert len(paths)==47
    for pid in sorted(paths,key=lambda k:(k not in ('26','13','14','22'),k)):
        name=f'river/{pid}.zip'
        if (stash/name).exists():continue
        path=get((name,site+paths[pid]))
        if path:print(pid, path.stat().st_size,flush=True)
        time.sleep(2)


from features import Locator,emit
from archive import pack_ring
from html import unescape

def read_rivers(pid,basins):
    z=zipfile.ZipFile(stash/f'river/{pid}.zip')
    src=next(p for p in z.namelist() if Path(p).name.startswith('W05-') and p.endswith('.xml'))
    years='20'+Path(src).name[4:6]
    pt=re.compile(rb'<jps:GM_Point id="([^"]+)"[^>]*>.*?<DirectPosition.coordinate>([^<]+)',re.S)
    segments=re.compile(rb'<jps:GM_Curve id="([^"]+)".*?</jps:GM_Curve>',re.S)
    points=re.compile(rb'<GM_PointRef.point idref="([^"]+)"|<DirectPosition.coordinate>([^<]+)')
    elements=re.compile(rb'<ksj:GB02 id="[^"]+">.*?</ksj:GB02>',re.S)
    def chunks(f):
        buf=b''
        while data:=f.read(1024*1024):
            buf+=data
            end=max(buf.rfind(end)+len(end) if end in buf else 0 for end in (b'</jps:GM_Point>',b'</jps:GM_Curve>',b'</ksj:GB02>'))
            if end:
                yield buf[:end]
                buf=buf[end:]
        if buf:yield buf
    fixed={}
    lines={}
    paths=defaultdict(list)
    priority=defaultdict(int)
    def field(entry,k):
        found=re.search(b'<ksj:'+k+b'[^>]*>([^<]+)',entry)
        return unescape(found[1].decode().strip()) if found else ''
    with z.open(src) as f:
        for block in chunks(f):
            fixed.update(pt.findall(block))
            for item in segments.finditer(block):
                cs=b' '.join(fixed[k] if k else value for k,value in points.findall(item[0]))
                raw=np.fromstring(cs,sep=' ').reshape((-1,2))
                if len(raw)>=2:
                    lines[item[1]]=np.column_stack(projection(raw[:,1],raw[:,0]))
            for item in elements.finditer(block):
                entry=item[0]
                code=field(entry,b'RIC') or field(entry,b'WSC')
                name=field(entry,b'RIN')
                kind=field(entry,b'COP')
                ref=re.search(rb'<ksj:LOC idref="([^"]+)"',entry)
                if not ref or ref[1]not in lines:continue
                if not name or name in ('名称不明','不明','無名','無名河川','（不明）','指定区間外','名称なし'):continue
                key=(code,name)
                if kind in ('5','6','7','8'):
                    # Preserve the original index but not synthetic links through lake water.
                    paths.setdefault(key,[])
                    continue
                paths[key].append(lines[ref[1]])
                priority[key]=max(priority[key],3 if kind=='1'else 2 if kind in ('2','3') else 1)
    assert paths,pid
    result=[]
    for n,((code,name),parts)in enumerate(sorted(paths.items())):
        if not parts:continue
        merged=sh.line_merge(sh.MultiLineString(parts))
        for target in basins.query(merged,predicate='intersects'):
            merged=sh.difference(merged,basins.geometries[target])
        if merged.is_empty:continue
        piece=max(sh.get_parts(merged),key=lambda p:p.length)
        if not piece.length:continue
        lon,lat=to_ll(*piece.interpolate(.52,normalized=True).coords[0])
        level=priority[code,name]
        length=merged.length*math.cos(math.radians(lat))*.611496
        rank=max(0,round(45-6*level-4.6*math.log2(max(length*.45,1))))
        row=['r'+pid+'-'+str(n),name,round(lon,6),round(lat,6),'','水系代码 '+code[:6],'',years+' 年度 · 流路 '+code,rank]
        chart=[pack_ring(sh.get_coordinates(line))for line in sh.get_parts(sh.simplify(merged,.052,preserve_topology=False)) if line.length>.025]
        chart=[a for a in chart if len(a)>=4]
        if not chart:continue
        short=[]
        if length>29 or (length>12 and level>=3):
            for line in sh.get_parts(sh.simplify(merged,.43,preserve_topology=False)):
                if line.length>1:short.append(pack_ring(sh.get_coordinates(line)))
        result.append([row,[row[0],level,chart],short])
    return result

clean=stash/'river-surface'

def build(only):
    clean.mkdir(exist_ok=True)
    loc=Locator()
    lakes,_=layers('lakes-jp.zip',encoding='cp932')
    water=project(lakes)
    basins=sh.STRtree(sh.get_parts(sh.make_valid(water[sh.area(water)>1.5])))
    for p in sorted((stash/'river').glob('??.zip')):
        pid=p.stem
        if only and pid not in only:continue
        target=clean/(pid+'.json')
        if target.exists():continue
        values=read_rivers(pid,basins)
        codes,off=loc.locate([v[0][2:4] for v in values])
        for cid,pack in zip(codes,values):pack[0][4]=cid
        target.write_text(json.dumps(values,ensure_ascii=False,separators=(',',':')),'utf-8')
        print(pid,len(values),int(off.sum()),flush=True)
    if only:return
    done=sorted(clean.glob('??.json'))
    if len(done)!=47:print('processed',len(done),'of 47');return
    sections=[]
    rows=[]
    overview=[]
    for path in done:
        rivers=json.loads(path.read_bytes())
        rows.extend(r[0]for r in rivers)
        overview.extend([pack[0],pack[1],short]for row,pack,short in rivers if short)
        save('streams/'+path.name,[r[1] for r in rivers])
    save('overview/streams.json',overview)
    emit('rivers',rows)
    large={line[0] for line in overview}
    save('overview/rivers.json',sorted((row for row in rows if row[0]in large),key=lambda r:r[8]))
    print(len(overview),'major streams')

def banks():
    loc=Locator()
    centers={k:sh.Point(q) for k,q in loc.centers.items()}
    names={r['cid']:r['city']for r in loc.cities}
    parents={v:k for k,v in names.items() if v.endswith('市')}
    families=defaultdict(list)
    codes,regions=loc.codes,loc.index.geometries
    sh.prepare(regions)
    for file in sorted(clean.glob('??.json')):
        entries=json.loads(file.read_bytes())
        paths=[]
        for row,line,_ in entries:
            parts=[np.asarray(p).reshape((-1,2)).cumsum(axis=0)/64 for p in line[2]]
            paths.append(sh.MultiLineString(parts))
        pairs=loc.index.query(np.array(paths))
        townpairs=zip(*pairs)
        for i,j in townpairs:
            name=codes[loc.municipality[j]]
            if name[:2]!=file.stem:continue
            shape,flow=regions[j],paths[i]
            if not shape.intersects(flow):continue
            try:part=flow if shape.covers(flow) else shape.intersection(flow)
            except sh.errors.GEOSException:
                part=sh.buffer(shape,0).intersection(flow)
            if part.is_empty or part.length<.04:continue
            home=parents.get(names[name].split(' ')[0])
            for cid in ([name,home] if home and name!=home else [name]):
                row=entries[i][0].copy()
                sep=sh.shortest_line(centers[cid],part)
                lng,lat=to_ll(*sep.coords[-1])
                row[2:5]=[round(lng,6),round(lat,6),cid]
                families[cid].append((sep.length,row))
        print(file.stem,len(entries),pairs.shape[1],flush=True)
    for n in range(1,48):
        pid=f'{n:02d}'
        groups={}
        for key in families:
            if not key.startswith(pid):continue
            seen={}
            for _,row in sorted(families[key],key=lambda d:d[0]):
                if row[0] not in seen:seen[row[0]]=row
            groups[key]=list(seen.values())
        save('banks/'+pid+'.json',groups)
    print('municipalities with river geometry',len(families))

if __name__=='__main__':
    if 'fetch'in sys.argv:acquire()
    elif 'banks'in sys.argv:banks()
    else:build(sys.argv[1:])
