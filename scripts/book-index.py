"""Make kana and author keys from the same records as the text. Requires opencc."""
from pathlib import Path
from zipfile import ZipFile
from io import TextIOWrapper
from opencc import OpenCC
import json, csv, ast, re

cache=Path('.work/research')
with ZipFile(cache/'aozora.zip') as z:
    people=[r for r in csv.reader(TextIOWrapper(z.open(z.namelist()[0]),encoding='utf-8-sig')) if r[0].isdigit()]
index={int(r[0]):r for r in people if r[23]=='著者'}
more={
    'jiguchi':'じぐち',
    'e-momotaro':'ももたろうばなし','e-kintaro':'きんたろういちだいき','e-hanasaki':'むかしばなしはなさかじじい',
    'e-kitsune':'きつねのよめいり','e-suzume':'したきりすずめ','e-neko':'ねこのしばい','e-urashima':'うらしまたろう',
    'bunsho':'ぶんしょうどくほん','makura':'まくらのそうし','heike':'へいけものがたり',
}
simplify=OpenCC('t2s')
convert=str.maketrans('竜芥国国沢浜広黒発関桜観徳気転戦専実浅駅仏図曽帯気辺栄伝涙単学楽姉価亀恵横団対体後児豊浜円歩斉', '龙芥国国泽滨广黑发关樱观德气转战专实浅站佛图曾带气边荣传泪单学乐姐价龟惠横团对体后儿丰滨圆步齐')
dest={}
text=Path('src/data/library.ts').read_text('utf8')
for line in text.split('const titles:')[1].split('\n];')[0].splitlines()[1:]:
    key,title,zh,by,*_=ast.literal_eval(line.strip().rstrip(','))
    source=json.loads(Path('public/books',key+'.json').read_bytes())['sources'][0][2]
    found=re.search('card([0-9]+).html',source)
    if not found:
        kana=more[key]
        names=[]
    else:
        num=int(found[1])
        kana=index[num][2]
        names=[r[17]+r[18]+' '+r[21]+r[22]+' '+r[22]+r[21] for r in people if int(r[0])==num]
    keys=[kana, simplify.convert(by.translate(convert)),simplify.convert(title.translate(convert)),*names]
    dest[key]=list(dict.fromkeys(t for t in keys if t not in (by,title,zh) or t==kana))
assert set(dest)==set(json.loads(Path('src/data/editions.json').read_bytes()))
Path('src/data/bookKeys.json').write_text(json.dumps(dest,ensure_ascii=False,indent=2)+'\n','utf8')
print(len(dest),'keys')
