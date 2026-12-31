"""Source indexes: biographical metadata, recipes, heritage, local population and geography."""
from collections import defaultdict
from urllib.parse import urljoin
from pathlib import Path
from lxml import html
import time, re, sys, json, xlrd
from coordinates import out,readcsv,save
from directory import doc
from sources import stash,get
from cities import municipal
from PIL import Image

def build(photos=False):
    prefs={p['pref']:p['pid'].zfill(2) for p in readcsv('prefectures.csv')}
    citizens={p['cid'] for p in municipal()}
    result={code:{'people':[],'dishes':[],'heritage':[],'towns':{}} for code in prefs.values()}
    def listing(key):
        index=json.loads((stash/f'{key}-index.json').read_bytes())
        for i,(url,name) in enumerate(index,1):
            page=doc(f'{key}/{i:02d}.html')
            more=page.xpath('//li[@class="page-item next"]/a/@href')
            n=1
            while more:
                n+=1
                suffix=f'{key}/{i:02d}-{n}.html'
                if not (stash/suffix).exists():
                    get((suffix,urljoin(url,more[0])))
                    time.sleep(1.2)
                extra=doc(suffix)
                more=extra.xpath('//li[@class="page-item next"]/a/@href')
                page.extend(extra.xpath('//a[contains(@href,"/datas/")]'))
            yield name,url,page
    def person(el):return el.get('href').rsplit('/',1)[1]
    def clean(s):return ' '.join(s.split())
    readings={person(a):clean(' '.join(a.xpath('.//rt/text()'))) for a in doc('portrait.html').xpath('//a[contains(@href,"/datas/")]')}
    jobs=defaultdict(list)
    for name,_,index in listing('occupations'):
        for a in index.xpath('//a[contains(@href,"/datas/")]'):
            if name not in jobs[person(a)]:jobs[person(a)].append(name)

    portraits={}
    for name,url,index in listing('birth'):
        if name not in prefs:continue
        data=result[prefs[name]]
        data['birthPage']=url
        for a in index.xpath('//a[contains(@href,"/datas/")]'):
            id=person(a)
            who=clean(a.xpath('.//figcaption/text()')[0])
            year=clean(a.xpath('.//span[@class="year"]')[0].text_content()).replace('年','')
            img=a.xpath('.//img/@src')[0]
            portraits[id]=urljoin(url,img)
            data['people'].append([id,who,readings.get(id,''),year,'・'.join(jobs.get(id,[]))])
    for name,url,index in listing('food'):
        data=result[prefs[name]]
        data['foodPage']=url
        for a in index.xpath('//a[contains(@href,"/menu/")]'):
            name=clean(a.xpath('.//p[@class="tit"]')[0].text_content())
            data['dishes'].append([name,urljoin(url,a.get('href'))])
    for a in doc('japan-heritage.html').xpath('//a[contains(@href,"/stories/story")]'):
        def label(c):return '・'.join(clean(el.text_content()) for el in a.xpath(c))
        title=label('.//p[@class="st"]')
        subtitle=label('.//p[@class="txt"]')
        era=label('.//ul[@class="period"]/li')
        for pref in a.xpath('.//ul[@class="prefecture"]/li'):
            pid=prefs.get(pref.text_content().strip())
            if pid:result[pid]['heritage'].append([title,subtitle,era,a.get('href')])
    def tab(name):
        doc=xlrd.open_workbook(stash/f'stat-{name}.xlsx').sheet_by_index(0)
        return {str(doc.cell_value(n,7)).strip():doc.row_values(n)[10:] for n in range(10,doc.nrows)}
    a,b,c,g=[tab(k) for k in 'ABCG']
    def num(n):return n if type(n) in (float,int) else None
    for key in sorted(citizens):
        if key in a:
            result[key[:2]]['towns'][key]=list(map(num,[a[key][0],a[key][3],b[key][0],b[key][1],c[key][4],g[key][1]]))
    print('unmatched towns',sorted(citizens-a.keys()))
    print(len(portraits),'portraits;',sum(len(e['dishes']) for e in result.values()),'dishes;',len({p[3] for e in result.values() for p in e['heritage']}),'heritage')
    if photos:
        folder=out/'people'
        folder.mkdir(exist_ok=True)
        for i,(id,url) in enumerate(portraits.items(),1):
            path=folder/f'{id}.jpg'
            if path.exists():continue
            src=get((f'avatars/{id}.jpg',url))
            if src:
                try:
                    with Image.open(src) as im:
                        im.verify()
                    path.write_bytes(src.read_bytes())
                except Exception as err: print(id,err)
            if i%60==0:print('downloaded',i)
            time.sleep(1.05)
    for pid,data in result.items():
        for p in data['people']:
            p.append(1 if (out/f'people/{p[0]}.jpg').exists() else 0)
        save(f'culture/{pid}.json',data)
    print('saved',len(result),'regions')
if __name__=='__main__':build('--images' in sys.argv)
