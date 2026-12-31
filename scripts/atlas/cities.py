from coordinates import readcsv,save
from opencc import OpenCC
from pykakasi import kakasi
from collections import Counter

# Some island councils are based in other cities. Pin the actual islands rather than the offices.
anchors={'07546':(140.98731,37.4548),'47381':(124.086,24.3312),
         '46303':(130.4183,30.8106),'46304':(129.8583,29.8403)}

def municipal():
    changes={
        '22131':('22138','中央区','ちゅうおうく'),
        '22136':('22139','浜名区','はまなく'),
        '22137':('22140','天竜区','てんりゅうく'),
    }
    for row in readcsv('cities.csv'):
        cid = row['cid'].zfill(5)
        if '22131'<=cid<='22137':
            if cid not in changes:continue
            cid,new,kana=changes[cid]
            row.update(city='浜松市 '+new,citykana='はままつし '+kana,url='https://www.city.hamamatsu.shizuoka.jp/',phrase='')
        if cid in anchors:
            row['lng'],row['lat']=anchors[cid]
        row['cid']=cid
        yield row

def script(s):
    return s.translate(str.maketrans({
        "県":"县","広":"广","浜":"滨","沢":"泽","戸":"户","覇":"霸","児":"儿","栃":"栃","栄":"荣","黒":"黑",
        "団":"团","豊":"丰","会":"会","楽":"乐","観":"观","桜":"樱","塩":"盐","奥":"奥","国":"国","ヶ":"之",
        "辺":"边","発":"发","斎":"斋","亀":"龟","鉄":"铁","焼":"烧","浅":"浅","戦":"战","徳":"德","渋":"涩",
        "糸":"丝","売":"卖","横":"横","竜":"龙","関":"关","継":"继","瀬":"濑","巻":"卷","実":"实","恵":"惠",
        "尻":"尻","青":"青","滝":"泷","両":"两","鶏":"鸡","岡":"冈","宝":"宝","阪":"阪","縄":"绳",
        "気":"气","島":"岛","静":"静","穂":"穗","斉":"齐","満":"满","軽":"轻","庄":"庄","歩":"步",
        "駒":"驹","残":"残","仏":"佛","専":"专","蔵":"藏","湯":"汤","郷":"乡","鴨":"鸭",
    }))

def build():
    prefs=readcsv('prefectures.csv')
    cities=list(municipal())
    assert len(cities)==len(set(c['cid'] for c in cities))==1912
    town={(p['pref'],p['capital']) for p in prefs}
    capitals={(c['pref'],c['city']):c['cid'] for c in cities if (c['pref'],c['city']) in town}
    assert len(capitals)==47, town-set(capitals)
    s2=OpenCC('t2s')
    roman=kakasi()
    aliases={
        'さいたま市':'埼玉市','つくば市':'筑波市','いわき市':'磐城市','鳥取市':'鸟取市',
        '横須賀市':'横须贺市','神戸市':'神户市','別府市':'别府市','渋谷区':'涩谷区',
        'ひたちなか市':'常陆那珂市','むつ市':'陆奥市','ニセコ町':'新雪谷町','あわら市':'芦原市',
        '茅ヶ崎市':'茅崎市','薩摩川内市':'萨摩川内市','美瑛町':'美瑛町','かほく市':'河北市','うるま市':'宇流麻市',
    }
    def zh(s):return aliases.get(s,s2.convert(script(s)))
    primary="13104 26100 01100 40130 04100 27100 34100 23100 47201 15100 17201 39201 46201 18201 02201 01204 38201 20201 01206 42201 32201 14100 28201 36201 22100 03201 01202 43201 31201 04202 01223".split()
    places=[]
    for row in cities:
        full=row['city'].strip()
        kana=row['citykana'].strip()
        cid=row['cid']
        priority=primary.index(cid) if cid in primary else 34 if (row['pref'],full) in town else 60 if full.endswith('市') else 90 if ' ' in full else 70
        lon,lat=round(float(row['lng']),6),round(float(row['lat']),6)
        reading=''.join(k['hepburn'] for k in roman.convert(kana.replace(' ','')))
        short=zh(full).replace(' ','')
        if short==full.replace(' ',''):short=''
        places.append([cid,full,kana,short,reading,lon,lat,priority])
    places.sort(key=lambda x:(x[-1],x[0]))
    save('gazetteer.json',{'places':places,'prefs':[[p['pref'],p['prefkana'],zh(p['pref']),p['pref_en'],capitals[(p['pref'],p['capital'])],p['url']] for p in prefs]})
    for i,p in enumerate(prefs,1):
        save(f'offices/{i:02d}.json',{c['cid']:[c['url'],c['phrase'].strip()] for c in cities if int(c['pid'])==i})
    print(len(places),Counter(c[1][-1] for c in places))

if __name__=='__main__':build()
