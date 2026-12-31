"""Rebuild the local, paginated editions. Requires Python, requests, lxml."""
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO, TextIOWrapper
from pathlib import Path
from zipfile import ZipFile
from urllib.parse import urljoin
import csv
import hashlib
import json
import re

from lxml import html
from facsimiles import volumes, manifest
import jiguchi
import requests

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.work/research'
DEST = ROOT / 'public/books'
JTI = 'https://jti.lib.virginia.edu/japanese/texts/'
WORKS = {
    'tebukuro': [637], 'gon': [628], 'kumonoito': [92], 'mikan': [43017],
    'toshishun': [43015], 'gingatetsudou': [456], 'chumon': [43754],
    'merosu': [1567], 'ningen': [301], 'kusamakura': [776], 'kokoro': [773],
    'neko': [789], 'sangetsuki': [624], 'riryo': [1737], 'meijin': [621],
    'lemon': [424], 'sakura-tree': [427], 'inyei': [56642], 'sasame': [56698, 57416, 57394],
    'sakuranomori': [42618], 'makura': ['pillow'], 'hojouki': [975],
    'hojo-modern': [60669], 'tsurezure': [61411], 'genji': list(range(5016, 5072)),
    'heike': [f'heikevol{i}' for i in range(1, 14)], 'daraku': [42620],
    'momotaro':[18376], 'urashima':[3390], 'issun':[43457], 'suzume':[18378], 'hanasaki':[3391], 'kintaro':[18337],
    'peach':[100], 'yodaka':[473], 'goshu':[470], 'matasaburo':[462], 'yuki':[45679],
    'donguri':[43752], 'yamanashi':[46605], 'budo':[211], 'rousoku':[54372], 'shayo':[1565],
    'joseito':[275], 'botchan':[752], 'nijumenso':[57228], 'isu':[56648], 'koyahijiri':[521],
    'takekurabe':[56041], 'hosomichi':[61619], 'tosa':[832],
    'yume': [799], 'rashomon': [127], 'kaze': [4803], 'takase': [45245],
    'umi': [175],
    'nikko': [110],
    'musashino': [329],
    'tori': [1057],
    'winter': [52468],
    'hokuriku': [57268],
    'tono': [52504],
    'yukiguni': [54403],
    'yamanohito': [52505],
    'tsugaru': [2282],
    'fuji': [270],
    'hachikei': [1569],
    'tokyo': [49658],
    'tokaido': [448],
    'izutabi': [4657],
    'mura': [4812],
    'shiro': [429],
    'sakurajima': [56635],
    'hoichi': [42927],
    'snowwoman': [50326],
    'kachi': [18377],
    'zoo': [466],
    'nekoyaku': [464],
    'kuma': [1939],
    'nezu': [1949],
    'budori': [1924],
    'yamaotoko': [43758],
    'agni': [43014],
    'otogi': [307],
    'omoide': [1574],
    'hana': [42],
    'yabu': [179],
    'torokko': [43016],
    'kappa': [69],
    'hell': [60],
    'gears': [42377],
    'geka': [360],
    'kani': [1465],
    'meoto': [545],
    'nogiku': [647],
    'otsugomori': [56039],
    'jusan': [56040],
    'nigorie': [56042],
    'sansho': [689],
    'abe': [673],
    'mai': [58126],
    'gan': [45224],
    'toh': [50351],
    'shunkin': [56866],
    'kain': [204],
    'nayami': [1111],
    'woman': [201,202],
    'sand': [816],
    'omocha': [815],
    'tsukini': [859],
    'ao': [1768],
    'kori': [4869],
    'midare': [51307],
    'chiekosho': [46669],
    'teradonguri': [827],
    'science': [2358],
    'yukistory': [57467],
    'futon': [1669],
    'sanshiro': [794],
    'sorekara': [56143],
    'mon': [785],
    'aso': [751],
    'hakai': [1502],
    'yoake': [1504,1505,1506,1507],
    'musashi': [52395,52396,52397,52398,52399,52400,52401,52402],
    'sangoku': [52409,52410,52411,52412,52413,52414,52415,52416,52417,52418,52419,52420],
    'hokuetsu': [58400],
    'ugetsu': [60609],
    'chikuma': [1503],
    'furyu': [2710],
    'hananoki': [630],
    'bunka': [42625],
    'inaka': [1668],
    'shisha': [4388],
    'yasha': [3407],
    'engitaka': [46234],
    'onsyu': [496],
    'kusame': [3586],
    'yari': [1463],
    'kamikochi': [433],
    'lamp': [635],
    'shio': [43079],
    'michikusa': [783],
    'snowfall': [4156],
    'okami': [43753],
    'okunikko': [59402],
    'yoshino': [56867],
    'hanshichi': [1293,4641,983,1295,1003,965,1009,1004,966,970,959,1001,961,1023,1018,1020,997,1024,1014,999,1021,976,1010,991,990,1011,960,1026,992,1042,1056,1112,1105,1089,1118,1297,2416,1082,1099,1065,1062,996,482,1000,998,958,988,1028,1013,1017,1012,483,979,1019,981,977,1027,987,982,475,989,972,985,994,1025,1296,1022,1294,964],
}
VERSE = {815, 816, 1768, 4869, 859, 51307, 46669}
RUBY = re.compile(r'￹([^￺]+)￺([^￻]+)￻')

def get(key, url):
    path = CACHE / key
    if not path.exists():
        r = requests.get(url.replace('http:', 'https:'), timeout=45)
        r.raise_for_status()
        path.write_bytes(r.content)
    return path.read_bytes()

def decode_char(el):
    if el.get('class') == 'illustration':
        name = el.get('src')
        if name.startswith('fig462_'):
            return el.get('alt').removesuffix('の数式')
        fig = re.fullmatch(r'fig(\d+)_(\d+)\.png',name)
        assert fig,name
        data = get(name,urljoin(index[int(fig[1])][50],name))
        assert data.startswith(b'\x89PNG')
        (DEST/name).write_bytes(data)
        if fig[1]=='61619':
            return '素龍清書本の図' if name.endswith('01.png') else '行程図'
        return f"￹{el.get('alt')}￺@fig:{name}:{el.get('width')}:{el.get('height')}￻"
    if el.get('title') == 'kai':
        return '噲'
    plane, row, column = map(int, Path(el.get('src')).stem.split('-'))
    return ((b'\x8f' if plane == 2 else b'') + bytes((160+row, 160+column))).decode('euc_jis_2004')

def plain(text):
    return RUBY.sub(r'\1', text)

def normalize(text):
    return re.sub(r'\s+', '', text)

def extract(main, verse=False, subdivisions=False):
    for el in main.xpath('.//img'):
        el.text = decode_char(el)
    for skip in main.xpath('.//rp|.//aside|.//sup[@class="noteref"]'):
        skip.drop_tree()
    expected = normalize(plain(''.join(main.xpath('.//text()[not(ancestor::rt)]'))))
    for ruby in main.xpath('.//ruby'):
        base, reading = [ruby.find(x).text_content().strip() for x in ('rb', 'rt')]
        for child in list(ruby):
            ruby.remove(child)
        ruby.text = f'￹{base}￺{reading}￻'
    for mark in main.xpath('.//sup|.//sub'):
        role = mark.get('class') or mark.tag
        mark.text = f'￹{mark.text}￺@{role}￻'
    for el in main.iter():
        if el.tag in ('h3', 'h4', 'h2') or (el.tag=='h5' and subdivisions):
            el.text = '\n#' + el.tag[1] + (el.text or '')
            el.tail = '\n' + (el.tail or '')
        elif verse and el.tag=='br' and el.getnext() is not None and el.getnext().tag=='br' and not (el.tail or '').strip():
            el.tail = '\n#break\n'
        elif el.tag in ('br', 'div', 'p', 'section'):
            el.tail = '\n' + (el.tail or '')
    raw = [s for s in main.text_content().splitlines() if s.strip()]
    lines = stanzas(raw) if verse else [s.strip() for s in raw]
    assert expected == normalize(plain(''.join(re.sub('^#[2345]', '', s) for s in lines)))
    assert not any('\ufffd' in s or '￹' in plain(s) for s in lines)
    return lines

def stanzas(raw):
    lines, group = [], []
    for row in raw+['#break']:
        if row.strip().startswith(('#', '［＃改', '［＃ページの左右中央］')) or len(plain(row))>65:
            if group:
                lines.append('\n'.join(group))
                group=[]
            if row.strip()!='#break':
                lines.append(row.strip())
        else:
            group.append(row.rstrip().lstrip(' \t'))
    return lines

def parse(key):
    if isinstance(key, int):
        r = index[key]
        assert r[10] == 'なし'
        src = get(f'{key}.html', r[50]).decode('cp932').split('?>')[-1]
        if key==58400:
            # The two furigana spans in this file enclose an entire line of kanbun and an empty note.
            src=src.replace('<ruby><rb><span class="notes">［＃左にルビ付き］</span>※憧市様',
                            '<ruby><rb>懜憧市様</rb><rp>（</rp><rt>タナモノフウ</rt><rp>）</rp></ruby>')
            src=src.replace('<sub class="kaeriten">一</sub><img src="../../../gaiji/1-91/1-91-88.png" alt="※(「不／見」、第3水準1-91-88)" class="gaiji" /></rb>',
                            '<sub class="kaeriten">一</sub><ruby><rb><img src="../../../gaiji/1-91/1-91-88.png" alt="※(「不／見」、第3水準1-91-88)" class="gaiji" /></rb>')
            src=src.replace('剌<ruby><rb><span class="notes">［＃「刺」の左', '<ruby><rb>剌<span class="notes">［＃「刺」の左')
        if key==1503:
            src=re.sub(r'^　　　(その[一二三四五六七八九十]+|「千曲川のスケッチ」奥書)<br />',r'<h3>\1</h3>',src,flags=re.M)
            src=re.sub(r'^　　　　　([^　┏┃┗\r\n].*)<br />',r'<h4>\1</h4>',src,flags=re.M)
        if key == 3391:
            src = src.split('</h2>')[1].split('<hr>')[0]
            src,count = re.subn(r'<!r>([^<>（]+)（([^（）]+)）',r'<ruby><rb>\1</rb><rt>\2</rt></ruby>',src)
            assert count == 46
            main = html.fragment_fromstring(src,create_parent='div')
        elif key in (1505,1506,1507):
            # Stray closing divs split each of these three volumes well before its last chapter.
            section=src.split('<div class="main_text">')[1].split('<div class="bibliographical_information">')[0]
            main=html.fragment_fromstring(section,create_parent='div')
        else:
            main = html.fromstring(src).xpath('//*[@class="main_text"]')[0]
        if 'main_text' in src:
            passage=src.split('main_text',1)[1].split('bibliographical_information',1)[0]
            assert len(main.xpath('.//ruby'))==passage.count('<ruby>'),key
        title = r[4].split(' ', 1)[-1] if r[1] in ('源氏物語','細雪','夜明け前','宮本武蔵','三国志','或る女') else ''
        if r[1]=='半七捕物帳':
            assert r[4].startswith(f"{WORKS['hanshichi'].index(key)+1:02d} ")
            title=r[4]
        if key in (859,58400,60609):
            r=r.copy()
            r[9]={859:'新字旧仮名・北原白秋序を含む',58400:'新字旧仮名・初編・二編・註解・解説を含む',60609:'現代語訳・校注・解説を含む'}[key]
        edition = ' · '.join(filter(None, [title, r[27], r[28], r[9]]))
        credited = re.findall(r'校正：([^<\n]+)',src)
        proof = r[44] or (credited[-1].strip() if credited else '')
        by = '　'.join(label+value for label,value in [('录入 ',r[43]),('校对 ',proof)] if value)
        lines=[line for line in extract(main, key in VERSE, key in (52468,60609)) if line not in ('［＃改丁］','［＃改行］','［＃改ページ］','［＃改見開き］','［＃改頁］','［＃ページの左右中央］')]
        if key in (3391,43457,18337,18378,3390):
            lines=['#4'+line if re.fullmatch('[一二三四]',line) else line for line in lines]
        if key in (496,3586) or r[1]=='半七捕物帳':
            lines=['#4'+s if re.fullmatch('[一二三四五六七八九十廿〇]+',s) else s for s in lines]
        if key in (204,1502):
            lines=['#3'+s if re.fullmatch('第[壱弐参四五六七八九拾]+章',s) else
                   '#4'+s if re.fullmatch('（[一二三四五六七八九十]+）',s) else s for s in lines]
        if key==307:
            lines=['#3'+s if s in ('瘤取り','浦島さん','カチカチ山','舌切雀') else s for s in lines]
        if key in (1505,1506,1507):
            lines=['#3'+line if re.fullmatch('第[一二三四五六七八九十]+章',line)
                   else '#4'+line if re.fullmatch('[一二三四五六七八九十]{1,3}',line) else line for line in lines]
            assert sum(row.startswith('#3') for row in lines)=={1505:5,1506:7,1507:7}[key]
        return lines, title, [edition, by, r[13]]
    makura = key == 'pillow'
    work, part = ('SeiMaku', 'text') if makura else ('AnoHeik', key[5:])
    src = get(key+'.html', f'{JTI}{work}/{part}.html').decode('utf8')
    main = html.fromstring(src).xpath('//article/section')[0]
    edition = '枕草子 · Yuhodo, 1929' if makura else '平家物語 · Hobunkan, 1933'
    by = 'UVA Japanese Text Initiative · ' + ('Sachiko Iwabuch / Ryuichi Takahashi' if makura else 'Sachiko Iwabuchi / Atsuro Kagawa')
    return extract(main), '', [edition, by, f'{JTI}{work}/index.html']

def segments(line):
    if len(line) <= 330 or line.startswith('#') or '\n' in line:
        yield line
        return
    buf = ''
    for sentence in re.split(r'(?<=。)(?![」』])', line):
        buf += sentence
        if len(buf) >= 205:
            yield buf
            buf = ''
    if buf:
        yield buf

def paginate(parts):
    pages, titles, buf = [], [], []
    size, total = 0, 0
    start = True
    def flush():
        nonlocal size, buf, start
        if not buf:
            return
        pages.append({'title': '　'.join(filter(None, titles)) or '本文', 'start': start, 'lines': buf})
        size, buf, start = 0, [], False

    for lines, label, _ in parts:
        flush()
        start = True
        titles = [label, '', '', '']
        for line in (segment for text in lines for segment in segments(text)):
            if line[:2] in ('#2', '#3', '#4', '#5'):
                flush()
                level = int(line[1])-2
                heading = re.sub('￹[^￺]+￺@superscript￻','',line[2:])
                titles[level:] = [plain(heading).strip()] + [''] * (3-level)
                start = True
                if level<3:
                    continue
                line=line[2:]
            chars = len(plain(line))
            weight = chars + 37*line.count('\n') + (370 if re.search(r'@fig:[^:]+:\d{3,}:',line) else 0)
            if size and size + weight > 810 and size > 250:
                flush()
            buf.append(line)
            size += weight
            total += chars
            if size >= 670:
                flush()
    flush()
    original = ''.join(plain(line.removeprefix('#5')) for lines, _, _ in parts for line in lines if not line.startswith(('#2', '#3', '#4')))
    output = ''.join(plain(line) for page in pages for line in page['lines'])
    assert output == original and total > 1000, (total, len(original))
    assert output.strip().endswith(plain(parts[-1][0][-1]).strip())
    for page in pages:
        notes = []
        def move_note(match):
            text=match[2]
            if text not in ('改丁','改行','改頁','改ページ','改見開き'):
                notes.append(text)
            if not match[1]:return ''
            code=re.search(r'U\+([\da-fA-F]{4,5})',text)
            if code:return chr(int(code[1],16))
            jis=re.search(r'第[34]水準([12])-(\d+)-(\d+)',text)
            if jis:
                plane,row,col=map(int,jis.groups())
                return ((b'\x8f' if plane==2 else b'')+bytes((160+row,160+col))).decode('euc_jis_2004')
            if text.startswith('「木＋鑞のつくり」'):return '㯿'
            if text.startswith('「くさかんむり／稾」'):return '藳'
            if text.startswith('「魚＋昜」'):return '鰑'
            if text.startswith('「金＋插のつくり」'):
                notes.append('鍤の異体字は通行字体で表示')
                return '鍤'
            if text.startswith('垂直二等分線のある白い長方形'):return '￹◫￺@cut:￻'
            if text.startswith(('「□＜万」','四角万')):return '￹万￺@cut:￻'
            if text.startswith('「にんべん＋竹のつくり」'):return '￹竹￺@cut:￻'
            if text.startswith('感嘆符三つ'):return '！！！'
            if text.startswith('小書き平仮名ん'):return 'ん'
            if text.startswith('「穀」の「禾」に代えて「釆」'):
                notes.append('「穀」の異体字は通行字体で表示')
                return '穀'
            return '※'
        def clean(text):
            # Aozora can put a gaiji note inside a ruby base, with its glyph code after the ruby.
            text=re.sub(r'※※(￺[^￻]+￻)(［＃[^］]+］)(［＃[^］]+］)',r'※\2※\3\1',text)
            text=re.sub(r'※([^￹￺※［]*￺[^￻]+￻)(［＃[^］]*U\+[^］]+］)',r'※\2\1',text)
            def cut(match):
                letter=next(form for start,form in [('仝','サ'),('韈','韈'),('木／喬','橋')] if match[3].startswith('「'+start))
                notes.append(match[3]+'（字形復元）')
                return '￹'+match[1]+letter+'￺@cut:'+match[2]+'￻'
            text=re.sub(r'￹([^￺￻]*)※￺([^￻]+)￻［＃(「(?:仝|韈|木／喬)[^］]*)］',cut,text)
            text=re.sub(r'※([^￹￺※［]*￺[^￻]+￻)(［＃「(?:木＋鑞|くさかんむり／稾|魚＋昜|金＋插)[^］]+］)',r'※\2\1',text)
            while '［＃' in text:
                text,count=re.subn(r'(※?)［＃((?:(?!［＃)[^］])+)］',move_note,text)
                assert count,text[:200]
            return text
        page['title']=clean(page['title'])
        if page['title']=='おくのほそ道行程圖図':
            notes.append('底本見出し「おくのほそ道行程圖図」')
            page['title']='おくのほそ道行程圖'
        page['title']=page['title'].replace('雨月物語　雨月物語','雨月物語')
        lines=[clean(line) for line in page['lines']]
        page['lines']=[line for line in lines if line]
        assert page['lines'], (page['title'],notes)
        for line in page['lines']:
            assert not any(ch in plain(line) for ch in '￹￺￻'),line[:110]
        if notes:page['notes']=list(dict.fromkeys(notes))
    return pages, sum(len(RUBY.sub(lambda m:'' if m[2].startswith('@fig:') else m[1],line).replace('\n','')) for p in pages for line in p['lines'])

def write_outline(name,pages,sources,blob):
    target=DEST/'outline'
    target.mkdir(exist_ok=True)
    heads=[[i,page['title']] for i,page in enumerate(pages) if page['start']]
    chunks=[]
    first=blob.index(b'"pages":[')+9
    for i in range(0,len(pages),24):
        chunk=json.dumps(pages[i:i+24],ensure_ascii=False,separators=(',',':')).encode()[1:-1]
        end=first+len(chunk)
        assert blob[first:end]==chunk,(name,i)
        chunks.append([first,end-1])
        first=end+1
    data=dict(sources=sources,heads=heads,chunks=chunks)
    (target/f'{name}.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),'utf8')

def bind_endnotes(pages,expected):
    count=0
    for i,page in enumerate(pages):
        if page['start']: pending={}
        for j,line in enumerate(page['lines']):
            for number in re.findall(r'￹([〇一二三四五六七八九]+)￺@superscript￻',line):
                assert number not in pending
                pending[number]=(i,j)
            if pending and (label:=re.match('^([〇一二三四五六七八九]+)　',line)):
                if 'commentary' not in page:page['commentary']=j
                number=label[1]
                p,l=pending.pop(number)
                body=pages[p]['lines']
                body[l]=body[l].replace(f'￹{number}￺@superscript￻',f'￹{number}￺@note:{i}:{j}￻')
                count+=1
        if i==len(pages)-1 or pages[i+1]['start']:
            assert not pending,(i,pending)
    assert count==expected,count

def facsimile():
    pid = '1235974'
    raw = json.loads(get('manifest.json', f'https://dl.ndl.go.jp/api/iiif/{pid}/manifest.json'))
    ocr = json.loads(get('ndl-ocr.json', f'https://lab.ndl.go.jp/dl/api/book/fulltext-json/{pid}'))
    assert raw['label'] == '文章読本'
    assert any(row['label'] == 'Access Restrictions' and row['value']=='PDM' for row in raw['metadata'])
    assert len(ocr['list']) == len(raw['sequences'][0]['canvases']) == 160
    labels = {1:'表紙・色票',4:'序文',156:'結び・奥付',157:'巻末広告',159:'裏見返し',160:'裏表紙'}
    for record in raw['structures']:
        index = int(record['canvases'][0].split('/')[-1])
        heading,_,page = record['label'].partition('/')
        labels[index] = (labels.get(index,'')+'　'+heading).strip()
    pages = []
    for n,entry in enumerate(ocr['list'],1):
        assert entry['id'] == f'{pid}_{n}'
        text = entry['contents'].strip() if 4 <= n <= 158 else ''
        title = labels.get(n, title if pages else '')
        pages.append(dict(title=title, start=n in labels, lines=[text or '']))
    return dict(sources=[
        ['文章読本 · 中央公論社，昭和九年（1934）', raw['attribution'] + ' · PID ' + pid + ' · PDM',
         'https://dl.ndl.go.jp/pid/' + pid],
        ['次世代デジタルライブラリー · OCR', '按馆藏帧号计页；机器识别文字用于检索，不代替原书。', 'https://lab.ndl.go.jp/dl/book/' + pid]
    ], pages=pages)

def picture_book(name):
    raw,fields,images=manifest(name)
    pid,year,_=volumes[name]
    pages=[dict(title='表紙' if n==1 else '裏表紙' if n==len(images) else f'第 {n} 幅', start=True,lines=[''])
           for n in range(1,len(images)+1)]
    return dict(sources=[[
        fields['Title']+' · '+fields['Publication Date']+'（'+str(year)+'）',
        fields['Publisher']+'　'+raw['attribution']+' · PID '+str(pid)+' · PDM',
        'https://dl.ndl.go.jp/pid/'+str(pid)
    ]],pages=pages)

if __name__ == '__main__':
    CACHE.mkdir(parents=True, exist_ok=True)
    DEST.mkdir(parents=True, exist_ok=True)
    z = ZipFile(BytesIO(get('aozora.zip', 'https://www.aozora.gr.jp/index_pages/list_person_all_extended_utf8.zip')))
    with z.open(z.namelist()[0]) as f:
        index = {int(r[0]):r for r in csv.reader(TextIOWrapper(f, encoding='utf-8-sig')) if r[23] == '著者'}
    catalogue = {}
    with ThreadPoolExecutor(4) as pool:
        for name, keys in WORKS.items():
            parts = list(pool.map(parse, keys))
            pages, length = paginate(parts)
            if name=='hanshichi':
                heads=list(dict.fromkeys(p['title'].split('　')[0] for p in pages if p['start']))
                assert heads==[index[k][4] for k in keys] and len(heads)==69
            if name in ('hosomichi','ugetsu'):bind_endnotes(pages,365 if name=='hosomichi' else 1632)
            sources = [list(s) for s in dict.fromkeys(tuple(part[2]) for part in parts)]
            data = json.dumps(dict(sources=sources, pages=pages), ensure_ascii=False, separators=(',', ':')).encode()
            (DEST / f'{name}.json').write_bytes(data)
            catalogue[name] = dict(chars=length, pages=len(pages), sections=sum(p['start'] for p in pages),
                                   revision=hashlib.sha256(data).hexdigest()[:12])
            if len(pages)>=320:
                assert b'@note:' not in data
                write_outline(name,pages,sources,data)
                catalogue[name]['parts']=True
            print(name, *list(catalogue[name].values())[:3])
    scans={}
    for name,(pid,year,count) in volumes.items():
        scan = facsimile() if name=='bunsho' else picture_book(name)
        row=manifest(name)[2][0]
        scans[name]=dict(width=row['width'],height=row['height'],year=year)
        data=json.dumps(scan,ensure_ascii=False,separators=(',',':')).encode()
        (DEST/(name+'.json')).write_bytes(data)
        catalogue[name]=dict(chars=0,pages=count,sections=sum(p['start'] for p in scan['pages']),
                              revision=hashlib.sha256(data).hexdigest()[:12])
    jiguchi.register(catalogue, scans)
    (ROOT / 'src/data/facsimiles.json').write_text(json.dumps(scans,indent=2)+'\n',encoding='utf8')
    (ROOT / 'src/data/editions.json').write_text(json.dumps(catalogue, indent=2)+'\n', encoding='utf8')
