"""Extract credited catalogue facts and link back for essays, recipes and art."""
from collections import defaultdict
from directory import doc
from sources import get,stash
from coordinates import out,save,json,readcsv
import sys,re,time

def crawl(which):
    if which=='craft':
        f=get(('craft-guide-map.xml','https://kougeihin.jp/wp-sitemap.xml'))
        urls=sorted(set(re.findall(r'https://kougeihin.jp/craft/[a-z0-9-]+/',f.read_text('utf8'))))
        todo=[('craft/'+u.split('/')[-2]+'.html',u) for u in urls]
    else:
        todo=[]
        for path in sorted((out/'culture').glob('*.json')):
            todo.extend((f'recipe/{path.stem}-{i}.html',u)for i,(name,u)in enumerate(json.loads(path.read_bytes())['dishes']))
    print(which,len(todo))
    for i,(k,url) in enumerate(todo):
        if (stash/k).exists():continue
        get((k,url))
        if i%50==0:print(which,i,flush=True)
        time.sleep(1.6)

def clean(s):
    return ' '.join(s.split())

def fold(s):
    return re.sub(r'（[材料用具]+）|[ ・\u3000]','',s).replace('ヶ','ケ').replace('塚','塚').replace('簞','箪')

def anime(codes,locations):
    rows=defaultdict(list)
    for a in doc('anime-list.html').xpath('//a[contains(@href,"places/")]'):
        name=clean(a.xpath('string(.//h3)'))
        pref,area=[clean(v.text_content())for v in a.xpath('.//p/span')[:2]]
        pid=codes[pref]
        address=area.split('（')[0].replace('ほか','')
        if area in ('男木島','女木島'):address='高松市'
        if area=='さいたま市（岩槻）':address='さいたま市岩槻区'
        if area=='（都電荒川線早稲田駅近辺）':address='新宿区'
        cid=locations[pid].get(fold(address),'')
        row=[cid,name,area,a.get('href')]
        if row not in rows[pid]:rows[pid].append(row)
    return rows

def match(pid,locations,area):
    found=[]
    # Avoid counting homonymous towns as sites: a prefecture-level or old district name stays at that scope.
    for part in re.split(r'[、，,\/／・\s]+',area):
        loc=fold(part.split('（')[0])
        if not loc or '旧' in loc:continue
        for key,cid in locations[pid].items():
            if (loc==key or loc.endswith('郡'+key) or loc.endswith('県'+key) or loc.endswith('府'+key) or loc.endswith('都'+key)) and cid not in found:
                found.append(cid)
    return found

def crafts():
    index={}
    for f in (stash/'craft').glob('*.html'):
        if f.stem.startswith('area-'):continue
        d=doc(f.relative_to(stash))
        table={s.text_content().strip():clean(s.getnext().text_content())for s in d.xpath('//th') if s.getnext() is not None}
        name=table.get('工芸品名')or d.xpath('string(//h1[@class="detail_title"])')
        name={'東京手彫印章':'東京手彫り印章'}.get(name,name)
        index[fold(name)]=[table.get('よみがな',''),table.get('工芸品の分類',''),table.get('主要製造地域',''),f.stem]
    return index

def cook(pid,index):
    k=f'recipe/{pid}-{index}.html'
    if not (stash/k).exists():return ['','']
    fields={}
    d=doc(k)
    for el in d.xpath('//h3|//h4|//dt|//th'):
        label=el.text_content().strip()
        if label in ('主な伝承地域','主な使用食材') and el.getnext() is not None:
            value=clean(el.getnext().text_content())
            if len(value)<=100:fields[label]=value
    return [fields.get('主な伝承地域',''),fields.get('主な使用食材','')]

def publish():
    db=json.loads((out/'gazetteer.json').read_bytes())
    codes={p[0]:p[4][:2] for p in db['prefs']}
    locations=defaultdict(dict)
    for cid,name,*_ in db['places']:locations[cid[:2]][fold(name)]=cid
    stories=anime(codes,locations)
    rows=json.loads((stash/'craft-table.json').read_bytes())
    index=crafts()
    missing=set(index.keys())
    unlinked=[]
    matched=foods=0
    ids=set()
    counts=[0,0]
    for pid,titles in rows.items():
        items=[]
        for title in titles:
            k=fold(title)
            if k not in index:unlinked.append(title)
            missing.discard(k)
            kana,kind,area,slug=index.get(k,('','','',''))
            towns=match(pid,locations,area)
            matched+=bool(towns)
            ids.update(towns)
            items.append([towns,title,kana,kind,area,slug])
        dishes=[]
        for i,(name,url)in enumerate(json.loads((out/'culture'/(pid+'.json')).read_bytes())['dishes']):
            area,goods=cook(pid,i)
            foods+=bool(area)
            towns=match(pid,locations,area)
            ids.update(towns)
            dishes.append([towns,name,area,goods,url])
        counts[0]+=sum(bool(s[0])for s in stories[pid])
        counts[1]+=len(stories[pid])
        save('almanac/'+pid+'.json',{'anime':stories[pid],'crafts':items,'dishes':dishes})
    print('works/venues',counts,'regional',[(i[1],i[2])for group in stories.values()for i in group if not i[0]][:6])
    print('towns identified',len(ids),'craft index',len(index),'links',matched,'extra',sorted(missing)[:20],'no link',unlinked[:12],'recipes',foods)

if __name__=='__main__':
    if len(sys.argv)>1:crawl(sys.argv[1])
    else:publish()
