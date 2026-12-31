"""Local book type for devices with no Japanese Mincho; load frequent signs and rarities separately."""
from pathlib import Path
from collections import Counter
from io import BytesIO
from zipfile import ZipFile
import json, shutil
from fontTools.ttLib import TTFont
from fontTools import subset

cache=Path('.work/research')
out=Path('public/fonts')
counts=Counter()
for name,item in json.loads(Path('src/data/editions.json').read_bytes()).items():
    if not item['chars']:continue
    edition=json.loads(Path('public/books',name+'.json').read_bytes())
    for page in edition['pages']:
        counts.update(''.join(page['lines']))
face=TTFont(cache/'ship.ttf')
rest={ord(c) for c in counts if ord(c)>0x2df and c not in '￹￺￻'}
available=face.getBestCmap()
kanji=[ord(c) for c,_ in counts.most_common() if ord(c)in rest and ord(c)in available]
shutil.copyfile(cache/'ship-ofl.txt',out/'reader-OFL.txt')
def save(font,glyphs,key):
    if not glyphs:return
    settings=subset.Options()
    settings.layout_features=['vert','vrt2','locl','ccmp']
    sub=subset.Subsetter(options=settings)
    sub.populate(unicodes=glyphs)
    sub.subset(font)
    rest.difference_update(glyphs)
    font.flavor='woff2'
    path=out/(key+'.woff2')
    font.save(path)
    assert set(TTFont(path).getBestCmap())>=set(glyphs)
    print(key,len(glyphs),path.stat().st_size)
for i,(a,b) in enumerate([(0,950),(950,3100),(3100,len(kanji))]):
    save(TTFont(cache/'ship.ttf'),kanji[a:b],'mincho'+str(i))
with ZipFile(cache/'hanazono-20170904.zip') as hana:
    (out/'hanazono-license.txt').write_bytes(hana.read('LICENSE.txt'))
    for letter in ['A','B']:
        f=TTFont(BytesIO(hana.read('HanaMin'+letter+'.ttf')))
        save(f,rest.intersection(f.getBestCmap()),'ideographs'+letter)
print('other signs',len(rest),sorted(map(chr,rest))[:45])
