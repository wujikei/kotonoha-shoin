from pathlib import Path
from zipfile import ZipFile
import argparse
import hashlib
import json

root = Path(__file__).resolve().parents[1]
cache = root / '.work/android'
parser = argparse.ArgumentParser()
parser.add_argument('--debug', action='store_true')
app = cache / ('Kotonoha-dev.apk' if parser.parse_args().debug else 'Kotonoha.apk')
fronts = json.loads((root / 'src/atlas/fronts.json').read_bytes())
originals = root / 'public/atlas'

def digest(data):
    return hashlib.sha256(data).hexdigest()

with ZipFile(app) as apk, ZipFile(cache / 'volumes/field.zip') as supplement:
    index = json.loads(apk.read('assets/shelf.json'))
    field = next(v for v in index['packs'] if v['key']=='field')
    with (cache / 'volumes/field.zip').open('rb') as stream:
        assert field['sha256'] == hashlib.file_digest(stream, 'sha256').hexdigest()
    tables = {k:v for f in (originals / 'plates').glob('*.json') for k,v in json.loads(f.read_bytes()).items()}
    photos = {r[0]:r[-1] for f in (originals / 'pictures').glob('*.json') for r in json.loads(f.read_bytes())}
    chapters = json.loads(apk.read('assets/site/atlas/field/index.json'))
    inside = 0
    extra = set()
    for cid, title, photo in chapters:
        if cid in fronts:
            path = 'fronts/' + fronts[cid]['name']
        elif photo:
            assert photo in index['photos'], title
            path = f'photo/{photo}.{photos[photo]}'
        else:
            name = tables[cid]['name']
            extra.add(name)
            assert supplement.read('atlas/album/' + name)==(originals / 'album' / name).read_bytes(), title
            continue
        assert apk.read('assets/site/atlas/' + path)==(originals / path).read_bytes(), title
        inside += 1
    assert sorted(extra) == index['field']
    assert sorted(supplement.namelist()) == ['atlas/album/'+name for name in index['field']]
    print(f'{len(chapters)} original frontispieces: {inside} in APK, {field["count"]} in field.zip')
    scans = json.loads((cache / 'scans/verified.json').read_bytes())
    seen = 0
    for folder in ('facsimile','prints','atlas/prints'):
        for source in (root / 'public' / folder).rglob('*.jpg'):
            path = source.relative_to(root / 'public').as_posix()
            assert digest(apk.read('assets/site/'+path))==scans[digest(source.read_bytes())], path
            seen += 1
    assert seen and seen==len(scans)
    print(f'{seen} original JPEG coefficient checks linked to {app.name}')
