"""Link cultural POIs to the current city outlines, with the OSM feature id as the source."""
from collections import Counter,defaultdict
from features import Locator,emit
from coordinates import *
from street_source import route
import unicodedata,re,sys
import lookup

terms=json.loads(Path('src/data/venueTypes.json').read_bytes())

def sanitize(s):
    return ' '.join(unicodedata.normalize('NFC',s).replace('\u200b','').split())

def yomi(src):
    s=unicodedata.normalize('NFKC',src).split(';')[0].strip()
    s=''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ'else c for c in s)
    return s if re.fullmatch('[ぁ-ゖー・0-9 ]{1,64}',s) else ''

def collect(path):
    with path.open(encoding='utf8')as f:
        for line in f:
            if not line.endswith('\n'):break
            key,tag,name,kana,x,y=json.loads(line)
            name=sanitize(name)
            if not re.search(r'[ぁ-ゟァ-ヿ一-鿿々〇a-zA-Zａ-ｚＡ-Ｚ]',name):continue
            if re.match(r'(?i)^(https?:|www\.|unknown\b|unnamed\b|名称不明|無名[の ]?|なし$|未定$)',name):continue
            if re.fullmatch(r'(?:[０-９\d一二三四五六七八九十]+丁目|公園|神社|展望台|記念碑|石碑|お寺|公民館|祠)',name):continue
            if not 122e7<=x<=154.4e7 or not 20e7<=y<=46e7:continue
            yield key,tag,name,yomi(kana),x/1e7,y/1e7

def build(path,preview):
    geo=Locator()
    data=list(collect(path))
    print('named',len(data))
    coords=np.array([r[4:]for r in data])
    towns,missing=geo.locate(coords)
    if missing.any():
        points=sh.points(np.column_stack(projection(*coords[missing].T)))
        d=sh.distance(geo.index.geometries[geo.index.nearest(points)],points)
        for i,v in zip(np.flatnonzero(missing),d):
            if v>3:towns[i]=''
    points=[]
    seen=defaultdict(list)
    for (key,tag,name,kana,x,y),city in zip(data,towns):
        if not city:continue
        word,_,_,_,rank=terms[tag]
        group=seen[city,tag,name]
        duplicate=next((r for r in group if (r[2]-x)**2+(r[3]-y)**2<.00038**2),None)
        if duplicate:
            if not duplicate[6] and kana:duplicate[6]=kana
            continue
        row=[key,name,x,y,city,word,kana,tag,rank]
        group.append(row)
        points.append(row)
    counts=Counter(r[7] for r in points)
    print('unique',len(points),'kana',sum(bool(p[6])for p in points),'offshore',missing.sum(),'removed',towns.count(''))
    print('pref',Counter(p[4][:2] for p in points).most_common(6),'places',len({p[4] for p in points}))
    print('types',counts)
    if not preview:
        emit('venues',points)
        lookup.features('venues')

if __name__=='__main__':
    trial='trial'in sys.argv
    build(route.with_suffix('.tmp') if trial else route,trial)
