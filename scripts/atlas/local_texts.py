"""Compile short Japanese reading indexes by place, CC BY-SA 4.0. See public/atlas/local/NOTICE.txt."""
import json,re,sys,html,collections
import japanera as je
from municipal_pages import folder,pages
from coordinates import save

redact=re.compile(r'<!--.*?-->|<ref\b[^>]*?/>|<ref\b[^>]*>.*?</ref\s*>|<(gallery|table|timeline|math|imagemap|pre|syntaxhighlight)\b[^>]*>.*?</\1\s*>|\{\|.*?\|\}',re.I|re.S)
reference=re.compile(r'\[\[([^[\]]+)\]\]')
brackets=re.compile(r'{{([^{}]*)}}')
heading=re.compile(r'^(==+) *(.*?) *\1\s*$')
discard=re.compile(r'[-{}<>*=#\[\]|＠^_^]|&\w+;|(?:http|www\.)|^\d{1,2}(?:月|日)|^(?:なお|また|それ|このほか|他に|しかし|これ|以下|こうし|詳しく|出典|上述|前述|出身|代表的な|一方|特に|※|注：|近年|同[市区町村])|要出典|要検証|:Category|要ページ|:ファイル|thumb|ピクセル|要説明',re.I)
image=re.compile(r'\[\[(?:ファイル|画像|File|Image|Category):',re.I)
history=re.compile(r'沿革|沿革史|歴史|産業史|人間史|経緯|市制施行|町制施行|年表|略史|行政区域の変遷|市域の変遷|行政区画の変遷|自治体の変遷|旧石器時代|縄文時代|江戸時代|歴代藩主|交通史')
scenery=re.compile(r'位置|地形|景観|概説|地理|地勢|地名|名前|地名の由来|概要|^概況$|特色|地質|文化|沿革|成り立ち|歴史')
events=re.compile(r'祭事|祭礼|祭り|まつり|祭典|催事|年中行事|伝統行事|行催事|イベント|行事')
harvest=re.compile(r'特産|名産|名物|土産|伝統工芸|郷土料理|ご当地|食文化|郷土の味|B級グルメ|農産物|水産物|物産|銘菓|郷土菓子|[酒漬菓]造|料理')
names=re.compile(r'有名人|出身者|出身の|著名な人物|出身人物|出身著名人|著名人|ゆかりの人|所縁の人|出身有名人|著名な出身|出身・関連|ゆかりのある|出身の人物|出身の主な人物|関連人物|出身[及ゆ]|出身の著名人|出身の有名人|著名な出身者|出身地|著名な郷土人|ゆかりの人物|ゆかりの有名人|市出身|主な出身|出身著名|出身の著名|出生者|出身・ゆかり|出身・在住|出身芸能人|出身者|出身者・ゆかり|出身の著名な|^人物$')
productions=re.compile(r'舞台[とにの]|を舞台|を題材|ロケ[地ー]|アニメ|登場する|登場した|関連作品|作品|撮影された|ゆかりの[映文作]|登場作品|小説|漫画|作品の舞台|フィクション|メディア出演|テレビドラマ|ご当地ソング')
ban_heading=re.compile(r'一覧表|初代|歴代|姉妹都市|友好都市|出典|外部リンク|関連項目|出身者一覧|関連書籍|参考文献|選挙|人口|沿革の詳細|気象|組合|市議会|災害派遣|統計|併合の経緯')
year=re.compile(r'^(?:紀元後)?([1-2]?[0-9]{3})年(?:度)?[ ]*([（(][^）)]{1,34}[）)])?[ 　]*(?:[・:：\-–―—－/ 　、]*)(.*)')
jp_age=re.compile(r'^((?:紀元前)?[一-龠]{2,5}(?:天皇)?(?:元|\d{1,2})年) *[（(]([1-2]?\d{3})年[）)] *[-・:：–―—－ 　、]*(.*)')
occasion=re.compile(r'花火|祭|踊り|おどり|まつり|フェス|祝典|山車|お囃子|郷土芸能|神楽|初詣|納涼|花見|花市|盆踊|パレード|行列|祭典|綱引|祇園|マラソン大会|紅葉まつり|音楽会|雪まつり|桜まつり|大文字|朝市|カーニバル|大会|博覧会|灯籠|パレード|七夕|市民祭|大祭|酉の市')
avoid=re.compile(r'要出典|要検証|出典無効|独自研究|違う|要曖昧さ回避|要ページ番号|要追加記述|要説明|いつ[?|？]|独自解釈|未検証|信頼性要検証|正確性|出典の明記|リンク切れ|暫定記事名|誰[?|？]|要購読|citation needed',re.I)
place_reject=re.compile(r'下記|次の通り|以下の通り|とおり|一覧を参照|詳しくは|詳細について|詳細は|のとおり|後述|通りである。$|は次の|写真は|表の|^主な|「.*」を参照|自治体名の|^一方、|^その他|^市章|^（|^;|^。|ほかを参照|出身者一覧|^「?日本の地名')
unsafe=re.compile(r'事件の|受刑者|被告|詐欺|暴力団|犯罪者|殺人|加害者|被害者|性犯罪|逮捕|AV[女男優]|風俗嬢|容疑|起訴|処刑|指名手配|凶悪|脱税|死刑|自殺|性加害|不祥事|ポルノ|ストリッパー')
symbol=str.maketrans('０１２３４５６７８９','0123456789')

periods=collections.defaultdict(list)
for dynasty in (je.ERA_DATA_GENERAL,je.ERA_DATA_DAIKAKUJI,je.ERA_DATA_JIMYOUIN):
    for era in dynasty:
        periods[era.kanji].append((era.since.year,era.until.year if era.until else 2026))

def compatible(y,local):
    if not local:return True
    local=local.replace('慶應','慶応').replace('元祿','元禄').replace('曆','暦').replace(' ','')
    for name,number in re.findall(r'([一-龠]{2,5}?)(元|\d{1,3}|[一二三四五六七八九十]{1,3})年',local):
        if name not in periods:continue
        if number.isdecimal():n=int(number)
        elif number=='元':n=1
        else:
            value=lambda s:'〇一二三四五六七八九'.index(s)
            tens,sep,ones=number.partition('十')
            if len(tens)>1 or len(ones)>1 or '十' in ones:return False
            n=(10*value(tens or '一')+value(ones or '〇')) if sep else value(number)
        if not any(n>0 and start+n-1==y and y<=until for start,until in periods[name]):return False
    return True

def template(m):
    tokens=m[1].split('|')
    key=tokens[0].strip().lower()
    if key in ['ruby','rubyl','仮リンク','読み仮名','読み方','small','nowrap','nowrap begin','large','lang-ja','ill','nowraplinks','ill2','ふりがな','仮リンク2','link-ja']and len(tokens)>1:return tokens[1].strip()
    if key in ['lang','lang2','font','文字色']and len(tokens)>2:return tokens[2].strip()
    if key in ['!','=','nbsp','ndash','br']:return ' '
    if key in ['ja-year','和暦','jyear','元号'] and len(tokens)>1 and tokens[1].isdigit():return tokens[1]+'年'
    return ''

def replace_link(m):
    if re.match(r':?(?:ファイル|画像|File|Image|Category|カテゴリ|[a-z]{2,6}):',m[1],re.I):return ''
    target,sep,name=m[1].partition('|')
    if '|'in name:return ''
    return name if name else target.split('#')[0]

def clean(line):
    line=line.strip()
    if len(line)>1500 or image.search(line)or avoid.search(line) or 'http'in line:return ''
    for _ in range(4):
        if '{{'in line:line=brackets.sub(template,line)
        if '[['in line:line=reference.sub(replace_link,line)
        if '[['not in line and '{{'not in line:break
    line=html.unescape(line.replace("'''",'').replace("''",'')).replace('\u200b','').replace('\ufeff','')
    line=re.sub(r'<[^>]+>','',line)
    return re.sub(r'\s+',' ',line).strip(' ・：:*;#\t　')

def intact(text):
    if not text or re.search(r'[\[\]{}=|<>_]|https?://|^\W*(?:画像|ファイル|テンプレート|フラグ|リンク切れ|リスト|キロメートル|トン\b|出典|座標|サムネイル|この項目)|\(\)|（）|^[-‒・、。:；／|]|（注|（：|[、：；…:・／/、,]$|□|�|要注釈|⇒|(?:参照|書籍名)[。 ]?$',text):return False
    if not re.search('[ぁ-ゖァ-ヺ一-龠]',text):return False
    for pair in ('「」','『』','［］','【】','（）','()','〈〉','《》'):
        if text.count(pair[0])!=text.count(pair[1]):return False
    return True

def biography(raw,text):
    link=re.match(r"^[『「' \u3000]*\[\[([^]|#]+)(?:\|([^]]+))?\]\]",raw)
    if not link or unsafe.search(text):return
    title=link[1].strip()
    if ':' in title:return
    name=link[2]or title
    if not 2<=len(name)<=22 or not text.startswith(name) or not intact(name):return
    if re.search(r'^\d{3,4}年|(?:学校|大学|高等学校|校長|編集者|株式会社|委員会|高等専門学校)$|^\d+月\d+日|[\[\]:/→]|一覧|生まれ|出身|関係者|設立|結成|在住|代表取締役|^大相撲|長者番付|独立行政法人|創業者|^(?:日本|明治|昭和|平成|大正|令和|江戸時代|歌手|俳優|漫画家|スポーツ|芸能人|落語家|お笑いタレント|小説家|作家|実業家|プロ野球選手|サッカー選手)[（(]?',name):return
    extra=text[len(name):].strip(' ：:-－、—–。')
    if extra.startswith(('（','(')):
        m=re.match(r'^[（(]([^()（）]{2,32})[）)]',extra)
        extra=m[1] if m else ''
    extra=extra.split('。')[0].strip(' ・、。')
    if len(extra)>34 or not intact(extra) or re.search(r'^に|^が|生まれ|在住|出身|^・|\d+年|^の|^と|^は|[?？!！]|とされ|以降|復活|[。:：]|詳細|当時|学校|大学卒業|[／]|^[ぁ-ん]',extra):extra=''
    if not extra and len(text)==len(name):return
    return [name,extra,title if title!=name else '']

def record_title(raw,text):
    t=re.sub('^([0-9]{1,2}月[0-9日曜土〜第、・下中上旬]*[ ：:-]+|[◆◇◉①-⑩●○■▲◎〇・※]+)','',text)
    label=re.split(r'(?:[（(]| [－—–\-：:] |[：:])',t)[0].strip(" '。　")
    if re.fullmatch(r'(?:主な)?(?:特産品?|土産物?|農産物|食べ物|祭典|祭事|催事|イベント|行事|まつり|伝統行事|グルメ|ご当地グルメ|工芸品|製品|名物|郷土料理|郷土芸能|祭礼|祭り|食文化|農業|産業|一覧|小説|映画|漫画|ドラマ|テレビドラマ|テレビアニメ|アニメ|作品)(?:[・、／](?:祭り|祭事|催事|祭礼|行事|イベント|まつり))*',label):return
    if len(label)>39 or not intact(label)or re.search(r'\d{4}年|にある|別名|参照|の一つ|以下|について|一覧|^かつて|^[1-9][、., ]|^その他|[?？]|なお|開催され|ここで|による|映画館|行われ|詳しくは|を参照|であり|要出典|^\d+月$|である|[、。]|^主に|^かつて|^近年|^この|^[0-9]+$',label):return
    link=re.match(r"""^[『「' \u3000]*\[\[([^]|#]+)(?:\|([^]]+))?\]\]""",raw)
    article=link[1] if link and (link[2]or link[1])in label and ':'not in link[1]else''
    add=t[len(label):].strip(' ：:-－、—–。')
    if add[:1] in ('（','(') and add[-1:] in ('）',')'):add=add[1:-1]
    if len(add)>65 or not intact(add) or unsafe.search(add)or '開催予定'in add:add=''
    return [label,add,article]

def when(text):
    text=text.translate(symbol)
    p=year.match(text)
    if p:
        y,date,s=p.groups()
        date=(date or '').strip('（）()')
        if date and not re.search('年|天皇|時代',date):return
        if date and not intact(date):return
    else:
        p=jp_age.match(text)
        if not p:return
        date,y,s=p.groups()
    if not 400<=int(y)<=2026 or len(date)>24 or not compatible(int(y),date):return
    s=s.strip('　 -－:：―–／、　')
    s=re.sub(r'^(\d{1,2}月(?:\d{1,2}日)?)\s*[：:—－\-―–、]+\s*',r'\1　',s)
    if len(s)>136:s=s.split('。')[0]+'。'
    if not 5<=len(s)<=150 or not intact(s) or place_reject.search(s) or re.search(r'年現在|未定|[。:：]$.*[。:：]$|^ごろ$|^頃$|^から|^まで|^以降|^代|^生|^没|^の|^ころ|^（|^と|^同|^この|^これ|^翌|^その|^に|^[〜～~\-]|予定|とき|^\d{3,4}年[頃代〜から]|[。].*(?:とき|関連)$',s):return
    if re.match(r'^\d+月(?:\d+日)?$',s)or re.search('以下|を参照|不詳|要出典|［|:en:|^-',s):return
    return [int(y),date,s]

def parse(record):
    key=record['key']
    cleantext=redact.sub('',record['text'])
    fields={'title':record['title'],'revision':record['id'],'date':record['timestamp'][:10]}
    topics=collections.defaultdict(dict)
    quotes=[]
    years=[]
    omitted={'08201':[(1842,'藩主となり')],'09206':[(782,'四本龍寺')]}
    path=[]
    for line in cleantext.splitlines():
        m=heading.match(line)
        if m:
            level=len(m[1])
            path=[r for r in path if r[0]<level]+[(level,clean(m[2]))]
            sect=' / '.join(r[1]for r in path)
            head=path[-1][1]
            skip=bool(ban_heading.search(sect))
            is_p=names.search(sect)
            is_history=history.search(sect)
            is_f=events.search(head)
            is_h=harvest.search(head)
            is_w=productions.search(sect)
            is_s=scenery.search(head)
            continue
        entry=line.lstrip(' *#:;　')
        if not entry or entry[0] in '}|;!<=':continue
        if path and skip:continue
        if not line.startswith(('*','#',':',';',' ')):
            if path and not is_s or not re.search(r'[。]',entry):continue
            if not path and not entry.startswith(("'''",'[[')):continue
            words=clean(entry)
            for k,sentence in enumerate(re.findall('[^。]+。',words)[:2]):
                s=sentence.strip()
                if not 15<=len(s)<=139 or not intact(s)or discard.search(s)or place_reject.search(s):continue
                if re.search('^[、。:：]|^-|^\\d{1,2}月|^ところで|^や|^さらに|これら|同年|^名称は|^同様に|以下|を参照|出典|現在の時刻|市章|市旗|現在の人口|^だが|^その|^よって|^この|^そこで|^ところが|^いずれ|^それ|^ところで|^ただし|^ここ|^つまり|^[→※]|^…|^次に|^同[じ一]|^しか|前記|^『|^例|市の一覧|^であり|^他に|^当[市町村]|次いで|同時に|などが挙げ|^その他|^このため|^または|^さらに|^なお|、。|、の|^$|^目次|^これ|^また、|^特記|^詳細は|^かつては、|\\d+年\\d+月\\d+日現在|^同様',s):continue
                caption=head if path else '冒頭'
                score=(38 if not path else 19 if history.search(caption)else 0)+(3 if k else 0)+max(0,len(s)-82)//4
                if re.search('北|東|南|西|[川島湾海丘崎谷平山池台湖岸港野原]|由来',s):score-=9
                if re.search('地名|由来|名の起源',caption):score-=3
                if re.search('一覧|変遷|歴史|文化財',caption):score+=51
                if re.search('面積|[０-９0-9]{4}|人口|地方区分|^旧|区に分類',s):score+=9
                if not any(s==q[2]for q in quotes):quotes.append((score,caption,s))
            continue
        if not path or not any((is_p,is_f,is_h,is_w,is_history)):continue
        text=clean(entry)
        if not text:continue
        if is_history:
            hit=when(text)
            if hit and hit not in years and not any(hit[0]==y and text in hit[2]for y,text in omitted.get(key,())):years.append(hit)
        if is_p and len(topics['people'])<450:
            v=biography(entry,text)
            if v:topics['people'].setdefault(v[0],v)
            continue
        bucket=''
        if is_w and not events.search(head):bucket='works'
        elif is_f and (occasion.search(text[:56])or len(head)<9):bucket='festivals'
        elif is_h and head not in ['文化・名物','文化･名物','文化・行事']:bucket='produce'
        if bucket:
            v=record_title(entry,text)
            if not v or re.search('により|の一覧|がいる|された|にある|してい|がある|で開催|による|で使用|に登場|が舞台|として|に指定|の作品|代表的な|現在は|（|にて|〔|とされる|が描|中継|はじめ|実施|放映|はない|もある|話題|このほか|など$|その他|行う|^ほか|は毎年|主な|が有名|の一つ|^同|は多い|で有名',v[0]):continue
            if bucket=='festivals'and not re.search(occasion.pattern+'|パレード|灯り|花まつり|祈願|報恩講|ふれあい|行進|運動会|演奏会|駅伝|盆踊|初日の出|ショー|フェア|綱引|コンテスト|納涼|イルミ|新年|歳時|行事|カーニバル|文化展|コンサート|巡行|節句|フリーマーケット|神事|相撲|行列|縁日|獅子舞|神輿|定期市|市民[体育文]|花市|火渡|盆踊|カウントダウン|雪あかり|七夕|祭礼|御開帳|特別公開|盆会|よさこい|十日市|だるま市|ほたるの夕べ',v[0]):continue
            if bucket=='works' and (re.fullmatch(r'映画|歌|歌謡曲|小説|舞台|作品|時代劇|テレビアニメ|テレビドラマ|ドラマ|アニメ|書籍|ゲーム|テレビ番組|アニメーション|音楽|漫画|映画作品|歌謡|CM|テレビ|楽曲|大河ドラマ|その他|NHK|テレビ映画|歌謡・演歌',v[0])or not re.search(r'\[\[|[「『]',entry)):continue
            if bucket=='produce'and (re.search(r'名所|旧跡|一覧|キャラ|特産品|行事|祭[り典]|記念館|博物館|ミュージアム|名産品|レジャー|イベント|神社|公園|資料館|指定文化財|商店街|[校駅]$|の里$|出典|市場|代表|物産館',v[0])or len(v[0])>24):continue
            topics[bucket].setdefault(v[0],v)
    quotes.sort(key=lambda q:q[0])
    fields['short']=[[h,s]for _,h,s in quotes[:3]]
    fields['years']=sorted(years,key=lambda x:x[0])
    for kind in ['works','produce','festivals','people']:
        fields[kind]=list(topics[kind].values())[:450 if kind=='people'else 120]
    return fields

def run(proof):
    directory=folder/'pending' if proof else pages
    records=sorted(directory.glob('?????.json'))
    if not proof:assert len(records)==1912
    packed=collections.defaultdict(dict)
    sizes=collections.Counter()
    n=collections.Counter()
    for path in records:
        data=parse(json.loads(path.read_bytes()))
        packed[path.stem[:2]][path.stem]=data
        for key in ('short','years','people','works','produce','festivals'):
            sizes[key]+=len(data[key])
            n[key]+=int(bool(data[key]))
    for key,entries in packed.items():
        if proof:
            path=folder/('trial/'+key+'.json')
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text(json.dumps(entries,ensure_ascii=False),'utf8')
        else:
            for cid,entry in entries.items():save('local/'+cid+'.json',entry)
    print(len(records),dict(sizes),dict(n),flush=True)

if __name__=='__main__':run('proof'in sys.argv)
