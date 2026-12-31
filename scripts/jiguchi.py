"""The NIJL / CODH ぢぐち facsimile (doi:10.20730/200006663) and Kuzushiji Dataset
(doi:10.20676/00000340). Adapted coordinates in src/data/jiguchi.json: CC BY-SA 4.0.
Run this script to regenerate the alignment; website builds use the checked-in table.
"""
from pathlib import Path
from zipfile import ZipFile
from io import TextIOWrapper
import csv
import hashlib
import json

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.work/kuzu'
STOCK = ROOT / 'public/facsimile/jiguchi'
CODH = 'https://codh.rois.ac.jp/'
BOOK = CODH + 'pmjt/book/200006663/'
LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/'
TITLES = ['表紙', '鶴と水仙', '笛と弁慶', '布袋と薄', '蛤と蟹', '烏賊と鬼', '閻魔とあくび', '裏表紙']
SOURCES = [
    ['ぢぐち · 一冊', '『日本古典籍データセット』（国文研所蔵）CODH 配信。doi:10.20730/200006663。全八幅原件，保留校色标板与藏印。书目未记刊年，卷内有鹤屋商标。', BOOK],
    ['ぢぐち · くずし字', '『日本古典籍くずし字データセット』（国文研所蔵／CODH加工）doi:10.20676/00000340。书院将 121 处字框配回整幅、分格与对读。字框不含全部旁注和画中文字。', CODH+'char-shape/book/200006663/'],
    ['CC BY-SA 4.0', '以上两套资料、重新定位的字框、对应释字表与局部展示均适用「署名—相同方式共享 4.0 国际」。', LICENSE],
    ['山下則子 · 江戸時代の見立とパロディ', '图 11–13 与第 12–13 页。后十格据其考释导读；此书可能刊于明和年间，未据推定填写出版年份。前十格只作读图练习，推读另标。', 'https://journals.library.brandeis.edu/index.php/PAJLS/en/article/download/1407/798/3400#page=12'],
    ['「絵地口」', '关于图画与谐音的关系，参看《精選版 日本国語大辞典》《デジタル大辞泉》。', 'https://kotobank.jp/word/絵地口-444509'],
    ['鶴と亀', '第一格的对比谚语，参看榛原图案资料。', 'https://museum.haibara.co.jp/design-collection/hyakka/13551-57'],
    ['鵺', '第三格参看半田山车祭的人偶解说。', 'https://dashimatsuri.jp/ningyou/nue'],
    ['獅子虎図屏風', '第四、五格参看千叶市美术馆对成对画题的说明。', 'https://www.ccma-net.jp/collection/works/4636/'],
    ['安宅の関', '第六格参看小松市对关所传说的介绍。', 'https://www.city.komatsu.lg.jp/kanko_bunka/kanko/2/6603.html'],
]


def register(catalogue, scans):
    pages = [dict(title=title, start=True, lines=['']) for title in TITLES]
    data = json.dumps(dict(sources=SOURCES, pages=pages), ensure_ascii=False, separators=(',', ':')).encode()
    (ROOT / 'public/books/jiguchi.json').write_bytes(data)
    catalogue['jiguchi'] = dict(chars=0, pages=len(pages), sections=len(pages), revision=hashlib.sha256(data).hexdigest()[:12])
    scans['jiguchi'] = dict(width=6048, height=4032, year=None)


# Deskewed CODH leaves → unmodified IIIF frames. SIFT+RANSAC, checked against the printed rules.
# n, side, first caption length, [left, gutter, right, top, bottom], [scale, skew, horizontal, vertical].
LEAVES = [
    (2, 2, 5, (139,1080,2005,188,2654), (1,0,791,527)),
    (3, 1, 5, (82,1024,1966,215,2683), (1,.0022,2867,556)),
    (3, 2, 5, (127,1073,2020,169,2688), (1,-.0084,913,548)),
    (4, 1, 10,(100,1057,1999,177,2702), (.9995,.0318,2741,604)),
    (4, 2, 5, (67,1070,2002,209,2685), (.9999,-.0133,883,558)),
    (5, 1, 6, (50,992,1933,243,2706), (1,0,2891,543)),
    (5, 2, 5, (122,1076,2033,146,2648), (.9999,-.0117,923,555)),
    (6, 1, 7, (68,1030,1983,182,2703), (1,.0042,2900,502)),
    (6, 2, 6, (119,1070,2029,169,2677), (1,-.0097,945,533)),
    (7, 1, 7, (111,1059,2006,230,2738), (1,.0041,2933,500)),
]


def bounds(matrix, left, top, right, bottom):
    a, b, dx, dy = matrix
    pts = [(a*x+b*y+dx, -b*x+a*y+dy) for x in (left,right) for y in (top,bottom)]
    xs, ys = zip(*pts)
    return [round(min(xs)), round(min(ys)), round(max(xs)-min(xs)), round(max(ys)-min(ys))]


def fetch(path, url):
    if path.exists():
        return
    import requests
    result = requests.get(url, timeout=90)
    result.raise_for_status()
    path.write_bytes(result.content)


def align():
    CACHE.mkdir(exist_ok=True, parents=True)
    STOCK.mkdir(exist_ok=True, parents=True)
    manifest = CACHE / '200006663.json'
    annotations = CACHE / '200006663.zip'
    fetch(manifest, BOOK + 'manifest.json')
    fetch(annotations, CODH + 'char-shape/dataset/v2/200006663.zip')
    record = json.loads(manifest.read_bytes())
    frames = record['sequences'][0]['canvases']
    assert record['license']==LICENSE and len(frames)==8
    from PIL import Image
    for n, frame in enumerate(frames, 1):
        path = STOCK / f'{n:03}.jpg'
        url = frame['images'][0]['resource']['@id']
        assert url.startswith(CODH+'pmjt/iiif/200006663/')
        fetch(path, url)
        with Image.open(path) as image:
            assert image.size==(6048,4032) and image.format=='JPEG'
            image.verify()
    with ZipFile(annotations) as z, z.open('200006663/200006663_coordinate.csv') as rows:
        letters = list(csv.DictReader(TextIOWrapper(rows, encoding='utf-8-sig')))
    panels = []
    for n, side, split, (left, gutter, right, top, bottom), matrix in LEAVES:
        marks = []
        for row in letters:
            if row['Image'] != f'200006663_{n:05}_{side}':
                continue
            x,y,w,h = (int(row[field]) for field in ('X','Y','Width','Height'))
            marks.append([chr(int(row['Unicode'][2:],16)), *bounds(matrix,x,y,x+w,y+h)])
        for x1, x2, cells in ((gutter,right,marks[:split]), (left,gutter,marks[split:])):
            box = bounds(matrix,x1,top,x2,bottom)
            x,y,w,h = box
            assert cells and all(x<=i<i+u<=x+w and y<=j<j+v<=y+h for _,i,j,u,v in cells)
            panels.append(dict(page=n,box=box,letters=cells))
    assert len(panels)==20 and sum(len(p['letters']) for p in panels)==len(letters)==121
    assert len(set(c[0] for p in panels for c in p['letters']))==78
    data = '[\n  '+',\n  '.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in panels)+'\n]\n'
    (ROOT / 'src/data/jiguchi.json').write_text(data, 'utf8', newline='\n')


if __name__ == '__main__':
    align()
    files = [ROOT / 'src/data' / name for name in ('editions.json','facsimiles.json')]
    tables = [json.loads(f.read_bytes()) for f in files]
    register(*tables)
    for f, table in zip(files, tables):
        f.write_text(json.dumps(table, indent=2)+'\n', 'utf8', newline='\n')
