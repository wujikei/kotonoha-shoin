"""Additional public views for municipalities absent from the main photography collection."""
from landscapes import mapping,describe,space,fetch,all_cities,unquote,defaultdict,Counter,out,json,re,sys
def holdings():
    direct={r[4] for f in (out/'pictures').glob('??.json') for r in json.loads(f.read_bytes())}
    places=json.loads((out/'gazetteer.json').read_bytes())['places']
    for cid,name,*_ in places:
        if any(k in direct and n.startswith(name+' ')for k,n,*_ in places if k[:2]==cid[:2]):direct.add(cid)
    return direct

def landmarks():
    ids=all_cities()
    direct=holdings()
    for pid in range(1,48):
        qs=' '.join('wd:'+q for q,k in ids.items() if int(k[:2])==pid and k not in direct)
        if not qs:continue
        q='''SELECT ?city ?item ?name ?img ?n WHERE {
        VALUES ?city {'''+qs+'''}
        ?item wdt:P131 ?city; wdt:P18 ?img; wikibase:sitelinks ?n; rdfs:label ?name .
        FILTER(LANG(?name)="ja" && ?n>0)
        }'''
        v=fetch(space/('sites-'+str(pid)+'.wd'),q)
        print(pid,len(v),flush=True)

def views():
    ids=all_cities()
    direct=holdings()
    byplace=defaultdict(list)
    def excluded(x):
        return re.search(r'庁舎|町役場|議会|役所|小学校|中学校|高等|合同庁|記章|高校|保育|大学|幼稚園|警察|消防|書館|跡地|病院|大学校|孤児|郡役|商工|工場|線$|国道|県道|演習場|発電所|サービスエリア|空港|放送局|自動車|郵便|証券|インターチェンジ|裁判所|選挙|団地|百貨店|スタジアム|信号場|発電所|パーキングエリア|水力|拘置|コミュニティ|倉庫|刑務|中継|幼保|商業|薬局|店$|銀行|踏切|道の駅|市営|会社|ホーム|トンネル|野球|水道|職業|交差点|保健|浄水|老人|交番|駐車|スキー|連隊|[0-9]号|支店|組合|テレビ',x)
    def weight(x):
        for i,words in enumerate(['温泉|街並|群落|街道|峡谷|棚田|集落|公園|湖$|祭|渓谷|桜|城$|滝$|庭園|景観|港$|花火|神宮|絶景|ヶ浜|海岸|湾$|岬$|大橋|水道橋|緑地|河口|湿原|群島|錦|海峡|運河|山$|岳$|古墳|宿$|城跡|美術館','灯台|宮$|川$|温泉郷|道場|名勝|庭$|寺$|堂$|神社$|橋$|博物館|神楽|伝統|小路|峠$|砂丘|池$|砂浜|泉$|高原|公会堂|堤$|島$|旧.*家|競演|塔$|洞|祭り|群$|神輿|踊り|史跡|竹林|堀|道路橋|森林|原生林|山荘|温泉','駅$|遺跡|ダム|渡船|発祥|遊歩道|茶屋|銅像|通り|展望台|鉄橋|史料館|動物園|資料館|文化財']):
            if re.search(words,x):return [50,20,2][i]
        return 0
    def unsuitable(k):
        return re.search('(?i)(school|\\\\bmap\\\\b|plan[_. -]|collage|montage|montazh|モンタージュ|flag|logo|coat.of.arms|emblem|badge|junior|student|kindergarten|police|building.office|prefectural.office|city.hall|gas.station|office.|\\\\bJR.*sign|post.office|signboard|marker|小学|中学|看板|道路標識|学校|神社案内|役場|市章|区章|村章|橋銘板|バス停|市役所|慰霊|入口標|平面図|地図|路線図|案内板|廃墟|校舎|図書館|津波被害|hospital|university|campus|railway.sign|hospital|st.*nameboard|記念碑|防災|給食|墓碑|石碑)',k)
    for path in space.glob('sites-*.wd'):
        for r in fetch(path,''):
            cid=ids[r['city']]
            if cid in direct:continue
            name=r['name']
            src=unquote(r['img'].split('/Special:FilePath/')[-1])
            score=weight(name)
            if not src.lower().endswith(('.jpg','.jpeg','.webp'))or unsuitable(src)or excluded(name)or not score:continue
            idx=(score*int(r['n'])**.6,name,src,r['item'])
            byplace[cid].append(idx)
    choices=defaultdict(list)
    for cid,names in mapping().items():
        if cid in direct:continue
        for name in names:
            hall=bool(re.search('(?i)hall|office|yakusho|役所|役場|庁舎|支所|役所|庁舎|yakuba|yakusyo|assembly',name))
            if not hall and unsuitable(name):continue
            byplace[cid].append((.1 if hall else 165,'',name,''))
    for cid,items in sorted(byplace.items()):
        seen=set()
        for score,name,src,q in sorted(items,reverse=True):
            if src in seen:continue
            seen.add(src)
            choices[cid].append((score,name,src,q))
    return choices

if __name__=='__main__':
    if 'sites'in sys.argv:landmarks()
    index=views()
    print('candidate cities',len(index),'non-halls',sum(x[0][0]>1 for x in index.values()))
    if 'metadata'in sys.argv:describe([v[2]for g in index.values() for v in g[:2] if v[3]])
