from collections import defaultdict
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import hashlib
import json
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
CACHE = ROOT / '.work/android'
OUTPUT = CACHE / 'volumes'
BUNSHO_SECTIONS = {'bunsho-language': 11, 'bunsho-style': 20, 'bunsho-writing': 50, 'bunsho': 67}
READINGS = json.loads((ROOT / 'src/data/recitals.json').read_bytes())
BUNDLED_PAGES = {page['voice'] for book in ('gon', 'momotaro') for page in READINGS[book]['pages']}
PACKS = {
    'bunsho-language': ('文章読本 · 语言篇影印', '谷崎润一郎，语言与文章、实用与艺术的 9 幅原件'),
    'bunsho-style': ('文章読本 · 文体篇影印', '谷崎润一郎，现代文与古典文、西方文章与日本文章的 30 幅原件'),
    'bunsho-writing': ('文章読本 · 写作篇影印', '谷崎润一郎，第二章「文章の上達法」的 17 幅原件'),
    'bunsho': ('文章読本 · 后卷影印', '谷崎润一郎，第三章至封底的 94 幅原件'),
    'field': ('风土选集', '补齐 365 篇特写的原片。已装六个地域卷可跳过'),
    'ground': ('近观山海', '精细地形、植被与夜光'),
    'streets': ('走进街巷', '建筑轮廓与街区细节'),
    'scenery': ('四季风景', 'FIND/47 各地摄影'),
    'north': ('北国', '北海道与东北'),
    'east': ('关东', '东京、神奈川与关东各县'),
    'central': ('中部', '北陆、甲信越与东海'),
    'kinki': ('近畿', '京都、大阪、三重等地'),
    'west': ('山阳山阴与四国', '中国地方、濑户内与四国'),
    'south': ('南国', '九州与冲绳'),
    'tales-first': ('日本昔话 · 童话原声', '浦島太郎、一寸法師、金太郎'),
    'tales-folk': ('人间故事 · 童话原声', '楠山正雄、新美南吉、小川未明与芥川龙之介'),
    'tales-fairy': ('山野来信 · 童话原声', '宫泽贤治短篇，含《注文の多い料理店》与《よだかの星》'),
    'tales-train': ('银河旅途 · 童话原声', '《银河铁道之夜》《风之又三郎》和《古斯柯布多力传记》'),
    'dict-a': ('あ行', 'あ〜お、ゔ开头的词'),
    'dict-k': ('か行', 'か〜こ、が〜ご开头的词'),
    'dict-s': ('さ行', 'さ〜そ、ざ〜ぞ开头的词'),
    'dict-t': ('た行', 'た〜と、だ〜ど开头的词'),
    'dict-n': ('な行', 'な〜の开头的词'),
    'dict-h': ('は行', 'は、ば、ぱ三行开头的词'),
    'dict-m': ('ま行・や行', 'ま〜も、や〜よ开头的词'),
    'dict-r': ('ら行・わ行', 'ら〜ろ及わ、を、ん开头的词'),
    'dict-x': ('词典例句', '中日对照词条的日文例句'),
}


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def add(archive, name, path, method=0):
    info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
    info.create_system = 0
    info.external_attr = 0x20
    info.compress_type = method
    if method == ZIP_DEFLATED and path.suffix in ('.js', '.css', '.html', '.svg', '.json', '.txt'):
        archive.writestr(info, path.read_bytes(), compresslevel=9)
        return
    info.file_size = path.stat().st_size
    with path.open('rb') as stream, archive.open(info, 'w') as entry:
        shutil.copyfileobj(stream, entry, 512 * 1024)


def photo_partition():
    return set(json.loads((ROOT / 'android/photos.json').read_bytes()))


def selections():
    data = (ROOT / 'src/data/saijiki.json').read_text('utf-8')
    covers = set(re.findall(r'/atlas/photo/(\d+)\.', data))
    for name in ['AtlasIndex.tsx', 'trails.ts']:
        code = (ROOT / 'src/atlas' / name).read_text('utf-8')
        covers.update(re.findall(r"\['\d\d','(\d+)'\]", code))
    plates = json.loads((ROOT / 'src/data/lessonPlates.json').read_bytes())
    covers.update(Path(p['picture']).stem for p in plates if p['picture'].startswith('/atlas/photo/'))
    chapters = json.loads((PUBLIC / 'atlas/field/index.json').read_bytes())
    fronts = json.loads((ROOT / 'src/atlas/fronts.json').read_bytes())
    covers.update(photo for cid, _, photo in chapters if photo and cid not in fronts)
    plates = {k: v for table in (PUBLIC / 'atlas/plates').glob('*.json') for k, v in json.loads(table.read_bytes()).items()}
    field = {plates[cid]['name'] for cid, _, photo in chapters if not photo and cid not in fronts}
    return sorted(photo_partition() | covers), sorted(field)


def scan_volume(n):
    return next((key for key, start in reversed(BUNSHO_SECTIONS.items()) if n >= start), None)


def partition(covers):
    parts = defaultdict(list)
    for section in ['terrain', 'lights', 'cover']:
        parts['ground'].extend((PUBLIC / 'atlas' / section / '12').glob('*.dat'))
    for tier in ['2', '3']:
        parts['streets'].extend((PUBLIC / 'atlas/streets' / tier).glob('*.dat'))
    for path in (PUBLIC / 'atlas/photo').glob('*'):
        if path.stem not in covers:
            parts['scenery'].append(path)
    for table in (PUBLIC / 'atlas/plates').glob('*.json'):
        n = int(table.stem)
        region = next(k for maximum, k in [(7, 'north'), (14, 'east'), (23, 'central'),
                                         (30, 'kinki'), (39, 'west'), (47, 'south')] if n <= maximum)
        for item in json.loads(table.read_bytes()).values():
            parts[region].append(PUBLIC / 'atlas/album' / item['name'])
    for path in (PUBLIC / 'facsimile/bunsho').glob('*.jpg'):
        section = scan_volume(int(path.stem))
        if section:
            parts[section].append(path)
    for key in PACKS:
        if key.startswith('dict-'):
            parts[key].extend((PUBLIC / 'diction' / key[-1]).glob('*.dat'))
        if key.startswith('tales-'):
            folder = PUBLIC / 'recitals' / key.removeprefix('tales-')
            parts[key].extend(p for p in folder.glob('*.flac') if p.stem not in BUNDLED_PAGES)
    return parts


def internal(name, covers):
    if name.startswith('facsimile/bunsho/') and name.endswith('.jpg'):
        return scan_volume(int(Path(name).stem)) is None
    if name.startswith('recitals/'):
        return Path(name).stem in BUNDLED_PAGES
    if name.startswith(('diction/', 'atlas/album/', 'atlas/terrain/12/', 'atlas/lights/12/',
                        'atlas/cover/12/', 'atlas/streets/2/', 'atlas/streets/3/')):
        return False
    return not name.startswith('atlas/photo/') or Path(name).stem in covers


def prepare():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    cache = CACHE / 'editions.json'
    prior = json.loads(cache.read_bytes()) if cache.is_file() else {}
    signatures = {}
    packs = []
    photos, field = selections()
    # A new lesson or route can reuse a photograph without invalidating installed volumes.
    parts = partition(photo_partition())
    parts['field'] = [PUBLIC / 'atlas/album' / name for name in field]
    catalog = json.loads((ROOT / 'media-lock.json').read_bytes())
    for key, (title, detail) in PACKS.items():
        if key.startswith(('dict-', 'tales-')) and key not in catalog:
            continue
        name = key + '.zip'
        target = OUTPUT / name
        files = sorted(set(parts[key]), key=lambda path: path.as_posix())
        if not files:
            raise ValueError(f'Missing offline content: {name}. Run npm run restore first.')
        fingerprint = hashlib.sha256()
        for path in files:
            fingerprint.update(path.relative_to(PUBLIC).as_posix().encode('utf8') + b'\0')
            fingerprint.update(sha(path).encode('ascii'))
        identity = fingerprint.hexdigest()
        known = prior.get(name)
        if not known or known[0] != identity or not target.exists() or sha(target) != known[1]:
            temp = target.with_suffix('.writing')
            with ZipFile(temp, 'w', allowZip64=False) as archive:
                for path in files:
                    add(archive, path.relative_to(PUBLIC).as_posix(), path)
            with ZipFile(temp) as archive:
                if archive.testzip() is not None:
                    raise ValueError(f'Bad archive: {name}')
            temp.replace(target)
            digest = sha(target)
        else:
            digest = known[1]
        signatures[name] = identity, digest
        count = len(files)
        size = target.stat().st_size
        print(name, count, size, digest[:12], flush=True)
        pack = dict(key=key, title=title, detail=detail, count=count, bytes=size, sha256=digest, file=name)
        if key in BUNSHO_SECTIONS:
            pack['scanStart'] = BUNSHO_SECTIONS[key]
        packs.append(pack)
    (CACHE / 'shelf.json').write_text(json.dumps(dict(packs=packs, photos=photos, field=field, recitals=sorted(BUNDLED_PAGES)), ensure_ascii=False), 'utf-8')
    cache.write_text(json.dumps(signatures), 'utf-8')


if __name__ == '__main__':
    prepare()
