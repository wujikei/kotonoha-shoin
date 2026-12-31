"""Japan Post town names; keep area exceptions and leading zeros intact."""
from zipfile import ZipFile
from io import TextIOWrapper
from collections import defaultdict
import csv, json, re
from coordinates import save,out
from sources import stash,get
from lookup import alias,bundle

source='https://www.post.japanpost.jp/service/search/zipcode/download/utf/zip/utf_ken_all.zip'

def hira(s):
    return re.sub('[ァ-ヶ]',lambda m:chr(ord(m[0])-96),s)

def build():
    path=stash/'postal-jp.zip'
    if not path.exists():get((path.name,source))
    with ZipFile(path)as z:
        records=list(csv.reader(TextIOWrapper(z.open('utf_ken_all.csv'),encoding='utf-8-sig')))
    places={k[0]:k for k in json.loads((out/'gazetteer.json').read_bytes())['places']}
    local=defaultdict(dict)
    search=[]
    for cid,_,code,pref_r,city_r,area_r,pref,city,area,*_ in records:
        assert re.fullmatch(r'\d{7}',code) and cid in places
        name,kana=places[cid][1:3]
        head=city.removesuffix(name.replace(' ',''))
        yomi=hira(city_r)
        if head and yomi.endswith(kana):
            parts=[[head,yomi[:-len(kana)]],[name,kana]]
        elif ' 'in name and yomi==kana.replace(' ',''):
            parts=list(map(list,zip(name.split(' '),kana.split(' '))))
        else:parts=[[city,yomi]]
        if area=='以下に掲載がない場合':continue
        town=local[cid[:2]].setdefault(cid,{'parts':[[pref,hira(pref_r)]]+parts,'records':[]})
        assert ''.join(p[0]for p in town['parts'])==pref+city
        qualifier=''
        if area.endswith(('村一円','町一円')) or 'の次に'in area:
            qualifier=area
            area=reading=''
        else:
            area,_,limit=area.partition('（')
            reading=hira(area_r.partition('（')[0])
            qualifier=limit.removesuffix('）')
        town['records'].append([code,area,reading]+([qualifier]if qualifier else []))
        title=area or qualifier
        search.append([cid+'-'+str(len(town['records'])-1),cid,title,reading,code+' '+alias(title)+' '+pref+city+title+' '+hira(pref_r+city_r)+reading])
    all_codes=set()
    for pref,entries in local.items():
        all_codes.update(entries)
        save('postal/'+pref+'.json',entries)
    parents=[p for p in places if p not in all_codes]
    assert all(any(k[:2]==i[:2] and places[k][1].startswith(places[i][1]+' ')for k in all_codes)for i in parents)
    print(len(all_codes),'areas',len(parents),'cities',len(records),'input records',len(set(row[4].split(' ')[0]for row in search)),'unique codes')
    bundle('postal',search)

if __name__=='__main__':build()
