"""Alternative illustrations for remote towns and sites with duplicate mountains.
Discovery via archived municipality pages; only explicit Commons authors and licences are used."""
import re,sys,json
from pathlib import Path
from collections import Counter,defaultdict
from photo_index import decode,shortlist,metadata,omissions
from landscapes import space,describe
from coordinates import out
from postcards import holdings,views
from municipal_pages import pages,folder

visual=re.compile(r'(?:^\s*(?:\|\s*[^=\[\]\n]{1,24}=\s*)?|\[\[)(?:(?:ファイル|画像|File|Image)\s*:)?([^\[\]|{}\n=/]{2,135}\.(?:jpg|jpeg|webp))\s*(?=\||\]\]|$)',re.I|re.M)
bad=re.compile(
    r'\b(?:map|flag|logo|coat|maple-leaf|baseball|train|office|hall|student|people'
    r'|portrait|clinic|school|airport|gym|university|hotel|campus|bus|station|museum sign'
    r'|TV|disaster|wreck|debris|convenience|post|truck|plaza|library|store|mayor|sign'
    r'|badge|atlas|kanji|slogan|building|emblem|sticker|electricity|monument|temple bell'
    r'|crossing|auto|police|bomb|hospital|damaged|factory)\b|cityhall|townhall|villagehall'
    r'|cityoffice|montage|composite|collage|[市村町]章|[市区村町]役|[看掲]板|役場|校|入口|警察|消防|兵|道路'
    r'|標識|被災|震災|市長|役所|新聞|署|横断|首長|病院|漫画|合併|パンフ|地図|跡地|案内|歴代|墓|案内図|空港|衛星|郵便|図書館|幼稚園|支所'
    r'|建設|国道|庁|学生|小児|授業|ロゴ|記念碑|ハザード|キャラクター|ウェイ|鉄道|バス|駐車|崩壊|工事|工場|選手|議会|店舗|番組|ドラマ|支社'
    r'|放送|戦争|公社|選挙|教室|スポーツ|公民館|校舎|書店|交番|津波|駅|動物園|大学|商工|高速|センター|役人|保育|航空|国体|野球|保健|銀行'
    r'|橋脚|俯瞰図|役員|慰霊|アニメ|モンタージュ|クイズ|イラスト|コンビニ|寮|路線|一覧|肖像|分館|跡碑|鉄塔|高架|広報|機関車|古地図|総合支庁'
    r'|踏切|バイパス|断層|発電|店舗|空襲|弾|津浪|死者|工業地帯|インターチェンジ|スタジアム|サービスエリア|グラウンド|食堂|ダム建|金融|本部|球場'
    r'|記念会館|スーパー|空中写真|団地|避難|歴史地図|記章|雪害|標柱|交通|卒業|事務|スキーム|マンション|内閣|医療|記念像|町旗|村旗|都道府県道'
    r'|議員|体育館|資料館|バスターミナル|中継所|道路元標|青年団|国土交通省|国土地理院|社会福祉|図面|劣化|旧版|爆撃|号墳|合成|の位置|乗り場|自治会'
    r'|市民センター|古写真|官公庁|記念写真|空撮写真.*国土|記念式典|下水道|トラック|農協|案内所|行政区画|航路図|図$|Fire Department'
    r'|19[345][0-9]|明治|大正|昭和[一二三四五]|江戸時代',re.I)
scenery=re.compile('町並|街並|集落|山並|桜|並木|滝|城|祭|温泉|河口|紅葉|渓谷|秋|冬|雪|初夏|夏の|春|高原|海岸|湖|湿原|原生|夜景|水田|田園|全景|公園|祭り|踊り|神楽|神輿|の森|洞窟|太鼓|花火|海水浴場|岬|砂浜|樹氷|港|日没|朝焼|夕日|庭園|街道|砂洲|菜の花|海峡|街路|山頂|眺望|夜明|清流|雲海|swamp|ocean|bay|forest|winter|tulips|garden|night|sunset|spring|autumn|alps|cherry|panoramic|townscape|rice field|street|landscape|skyline|mountains|highland|valley|festival|sakura|castle|lake|sunrise|waterfall|beach|coast|cape |matsuri|park|onsen|river|blossom|falls|shrine|temple',re.I)
weak=re.compile('駅$|学校$|球場$|役所$|区$|本部$|庁$|局$|体育館$|競技場$|展示場$|会館$|交通$|庁舎$')
def cities():
    return {r[0]:r[1].split(' ')[-1] for r in json.loads((out/'gazetteer.json').read_bytes())['places']}

def article(k):
    file=pages/(k+'.json')
    if not file.exists():file=folder/'pending'/file.name
    return json.loads(file.read_bytes()) if file.exists() else dict(text='')
def candidates(priority):
    known=holdings()
    wd=views()
    for k,city in sorted(cities().items()):
        if k in known or k not in priority:continue
        lines=article(k)['text']
        scores={}
        for pos,m in enumerate(visual.finditer(lines)):
            name=decode(m[1])
            if bad.search(name):continue
            score=6 if scenery.search(name)else 0
            if pos<8:score+=5
            if city[:-1] in name:score+=3
            if re.search(city+'役所',name):continue
            if score:scores.setdefault(name,score)
        for amount,label,title,_ in wd[k][:16]:
            if label and amount>=25 and not weak.search(label):scores[decode(title)]=max(8,scores.get(decode(title),0))
        for item in sorted(scores,key=scores.get,reverse=True):
            yield k,item
extra_plates=json.loads(Path(__file__).with_name('extra-plates.json').read_bytes())

def supplement(result,index):
    for cid,(label,title) in extra_plates.items():
        item=dict(**index[decode(title)],label=label,subject='')
        result[cid]=[item]+[v for v in result.get(cid,[]) if v['page']!=item['page']]

def obtain():
    describe([title for _,title in extra_plates.values()])
    choices=shortlist()
    present=holdings()
    exclude=omissions()
    selected={k:next((x for x in v if x['page'] not in exclude),None) for k,v in choices.items()}
    used=Counter(x['page']for x in selected.values()if x)
    empty=set(cities())-present-{k for k,v in selected.items()if v}
    weakplaces={k for k,x in selected.items()if x and (used[x['page']]>1 or weak.search(x['label'])or not x['label'] or x['w']<1450)}
    todo=empty|weakplaces
    multiple=defaultdict(list)
    for k,name in candidates(todo):
        if name not in multiple[k]:multiple[k].append(name)
    print('uncovered',len(empty),'upgrade',len(weakplaces),'with candidates',len(multiple))
    groups=[[title for k,v in multiple.items()if k in empty for title in v[:10]],
            [title for k,v in multiple.items()if k not in empty for title in v[:3]]]
    (space/'extras.json').write_text(json.dumps(multiple,ensure_ascii=False),'utf8')
    for group in groups:
        existing=metadata()
        plan=sorted({name for name in group if decode(name)not in existing})
        print('look up',len(plan))
        describe(plan)
def bundle():
    index=metadata()
    direct=shortlist()
    extra=json.loads((space/'extras.json').read_bytes())
    excluded=omissions()
    used=Counter()
    result={}
    geotagged=holdings()
    entries={k:[] for k in cities()if k not in geotagged}
    landmarks=views()
    priority=[]
    for k,opts in entries.items():
        positions=direct.get(k,[])
        for rank,entry in enumerate(positions):
            if entry['page']in excluded:continue
            score=50-min(28,rank*11)
            if not entry['label'] or weak.search(entry['label']):score-=23
            if entry['w']<1450:score-=8
            if scenery.search(entry['title']):score+=12
            opts.append((score,entry))
        subjects={decode(title):(label,q) for _,label,title,q in landmarks[k]}
        record=article(k) if k in extra else dict(text='')
        photos={decode(match[1]) for match in visual.finditer(record['text'])}
        for j,t in enumerate(extra.get(k,[])[:12]):
            img=index.get(decode(t))
            if not img or img['page']in excluded:continue
            score=22+(16 if scenery.search(img['title']) else 0)+(4 if img['w']>=1700 else -5)-j
            label,subject=subjects.get(decode(t),('',''))
            plate=dict(**img,label=label,subject=subject)
            if not subject:
                if decode(t) not in photos:continue
                plate['article']=record['id']
            opts.append((score,plate))
        if opts:priority.append((len(opts),k))
    for _,k in sorted(priority):
        items=entries[k]
        places={}
        for score,rec in sorted(items,key=lambda t:t[0]-42*used[t[1]['page']],reverse=True):
            places.setdefault(rec['page'],rec)
        result[k]=list(places.values())
        used[result[k][0]['page']]+=1
    supplement(result,index)
    target=space/'curated.json'
    target.write_text(json.dumps(result,ensure_ascii=False),'utf8')
    print('ready',len(result),'distinct',len(used))

if __name__=='__main__':
    if 'meta' in sys.argv:obtain()
    if 'bundle' in sys.argv:
        bundle()
