from pathlib import Path
from zipfile import ZipFile
import argparse
import hashlib
import io
import json
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'android'))
from entropy import DEST, jpegtran
from volumes import internal

cache = root / '.work/android'
parser = argparse.ArgumentParser()
parser.add_argument('--debug', action='store_true')
parser.add_argument('--full', action='store_true', help='Independently compare JPEG coefficients, markers and decoded audio')
options = parser.parse_args()
app = cache / ('Kotonoha-dev.apk' if options.debug else 'Kotonoha.apk')
fronts = json.loads((root / 'src/atlas/fronts.json').read_bytes())
originals = root / 'public/atlas'

def digest(data):
    return hashlib.sha256(data).hexdigest()

def verify_volumes(apk, index):
    manifest = json.loads((root / 'media-lock.json').read_bytes())
    originals = {name: (size, sha) for group in manifest.values() for part in group
                 for name, size, sha in part['files']}
    volumes = {p['key']: p for p in index['packs']}
    assert set(key for key in volumes if key.startswith('dict-')) == {
        key for key in manifest if key.startswith('dict-')}
    assert set(key for key in volumes if key.startswith('tales-')) == {
        key for key in manifest if key.startswith('tales-')}
    mounted = set()
    for pack in volumes.values():
        path = cache / 'volumes' / pack['file']
        assert path.stat().st_size == pack['bytes'], path
        with path.open('rb') as stream:
            assert hashlib.file_digest(stream, 'sha256').hexdigest() == pack['sha256'], path
        with ZipFile(path) as archive:
            assert len(archive.namelist()) == len(set(archive.namelist())) == pack['count']
            for entry in archive.infolist():
                name = entry.filename
                assert (entry.file_size, digest(archive.read(entry))) == originals[name], name
                mounted.add(name)
    for name in originals:
        if name.startswith('voices/'):
            continue
        assert name in mounted or 'assets/site/' + name in apk.NameToInfo, name
    for book, reading in json.loads((root/'src/data/recitals.json').read_bytes()).items():
        for page in reading['pages']:
            name = f"recitals/{reading['volume']}/{page['voice']}.flac"
            bundled = book in ('gon', 'momotaro')
            assert (page['voice'] in index['recitals']) == bundled
            assert (name in mounted) != bundled
            if bundled:
                assert digest(apk.read('assets/site/'+name)) == originals[name][1], name
    for kind in ('oral', 'screens', 'pronunciation'):
        for path in (root/'public'/kind).iterdir():
            assert apk.read('assets/site/'+kind+'/'+path.name) == path.read_bytes()
    assert [p['scanStart'] for p in index['packs'] if 'scanStart' in p] == [11,20,50,67]
    for key, pages in [('bunsho-language', range(11, 20)), ('bunsho-style', range(20, 50)),
                        ('bunsho-writing', range(50, 67)), ('bunsho', range(67,161))]:
        with ZipFile(cache / 'volumes' / volumes[key]['file']) as scans:
            assert scans.namelist() == [f'facsimile/bunsho/{n:03}.jpg' for n in pages]
    for n in range(1, 161):
        name = f'facsimile/bunsho/{n:03}.jpg'
        assert ('assets/site/' + name in apk.NameToInfo) == (n <= 10), name
        assert (name in mounted) == (n > 10), name
    print(f'{len(volumes)} offline volumes: {len(mounted)} distinct originals, including scans 11–160')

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
        assert 'assets/site/atlas/' + path in apk.NameToInfo, title
        if not path.endswith('.jpg'):
            assert apk.read('assets/site/atlas/' + path)==(originals / path).read_bytes(), title
        inside += 1
    assert sorted(extra) == index['field']
    assert sorted(supplement.namelist()) == ['atlas/album/'+name for name in index['field']]
    print(f'{len(chapters)} original frontispieces: {inside} in APK, {field["count"]} in field.zip')
    scans = json.loads((DEST / 'verified.json').read_bytes())
    photos = set(index['photos'])
    seen = set()
    names = set()
    changed = 0
    if options.full:
        verify_volumes(apk, index)
        tool = jpegtran()
        def normalize(data):
            return subprocess.run([tool,'-copy','all'],input=data,stdout=subprocess.PIPE,check=True).stdout
    for source in (root/'public').rglob('*.jpg'):
        path = source.relative_to(root / 'public').as_posix()
        if not internal(path,photos):
            continue
        name = 'assets/site/'+path
        before, after = source.read_bytes(), apk.read(name)
        key = digest(before)
        assert digest(after)==scans[key], path
        if before!=after:
            assert b'MPF\0' not in before, path
            changed += 1
            if options.full:
                assert normalize(before)==normalize(after), path
        names.add(name)
        seen.add(key)
    assert seen and seen==set(scans)
    assert names=={name for name in apk.namelist() if name.startswith('assets/site/') and name.endswith('.jpg')}
    print(f'{len(names)} JPEGs matched: {changed} repacked, {len(names)-changed} byte-identical in {app.name}')

    if options.full:
        sys.path.insert(0, str(root / '.work/mobile/tools'))
        import numpy as np
        import soundfile as sf
        tracks = {name for name in apk.namelist() if name.startswith('assets/site/voices/')}
        count = len(tracks)
        assert count
        duration = 0
        for source in sorted((root / 'public/voices').glob('*.wav')):
            path = 'assets/site/voices/' + source.stem + '.flac'
            tracks.remove(path)
            original, hz = sf.read(source, dtype='int16')
            decoded, rate = sf.read(io.BytesIO(apk.read(path)), dtype='int16')
            assert hz == rate and np.array_equal(original, decoded), path
            duration += len(decoded) / rate
        assert not tracks
        print(f'{count} FLAC tracks matched every source sample ({duration:.1f} s)')
