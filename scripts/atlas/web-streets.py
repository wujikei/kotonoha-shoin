"""Mirror street tiles for Pages without touching the source vertices or compressed streams."""
import argparse
import base64
import hashlib
import io
import json
import math
import struct
import subprocess
import zipfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'public' / 'atlas' / 'streets'
MANIFEST = DATA / 'pages.json'
packs = json.loads((ROOT / 'media-lock.json').read_bytes())['streets']
revision = hashlib.sha256(''.join(p['sha256'] for p in packs).encode()).hexdigest()[:12]


def download(pack):
    raw = subprocess.check_output(['curl', '-fsSL', '--retry', '4', '--retry-all-errors', '--max-time', '180',
        'https://github.com/wujikei/kotonoha-shoin/releases/download/media-v1/' + pack['name']])
    if hashlib.sha256(raw).hexdigest() != pack['sha256']:
        raise ValueError(pack['name'])
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        for name, _, sha in pack['files']:
            path = ROOT / 'public' / name
            if not path.resolve().is_relative_to(DATA):
                raise ValueError(name)
            payload = z.read(name)
            if hashlib.sha256(payload).hexdigest() != sha:
                raise ValueError(name)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(payload)


def partition(data, side, table, folder):
    # Four presence bits per 2x2 square. Bits 4 and 5 mean shared 2x2 and 4x4 files.
    flags = bytearray(side * side // 4)
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
    count = total = 0

    def block(x, y, width):
        nonlocal count, total
        ids = [(y + j) * side + x + i for j in range(width) for i in range(width)]
        size = sum(table[i+1] - table[i] for i in ids)
        if not size:
            return
        if width > 1 and size > 96 * 1024:
            half = width // 2
            for dy in (0, half):
                for dx in (0, half):
                    block(x + dx, y + dy, half)
            return
        offsets = [4 * (len(ids) + 1)]
        for i in ids:
            n = table[i+1] - table[i]
            offsets.append(offsets[-1] + n)
            if n:
                v, u = divmod(i, side)
                flags[v // 2 * (side // 2) + u // 2] |= (width // 2 << 4) | (1 << ((v % 2) * 2 + u % 2))
        chunks = [data[table[i]:table[i+1]] for i in ids]
        result = struct.pack('<' + 'I' * len(offsets), *offsets) + b''.join(chunks)
        if folder:
            (folder / f'{ids[0]}.dat').write_bytes(result)
        count += 1
        total += len(result)

    for y in range(0, side, 4):
        for x in range(0, side, 4):
            block(x, y, 4)
    return flags, count, total


def arrivals(blocks):
    locations = json.loads((DATA.parent / 'gazetteer.json').read_bytes())['places']
    starts = {}
    for place, _, _, _, _, lng, lat, _ in locations:
        tx = math.floor((lng+180)*16384/360)
        ty = math.floor((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*8192)
        bundle = str(tx//32*512 + ty//32)
        if bundle not in blocks:
            continue
        x, y = tx%32, ty%32
        layout = base64.b64decode(blocks[bundle])[y//2*16+x//2]
        if not layout & (1 << (y%2*2+x%2)):
            continue
        width = 1 << (layout >> 4)
        start = (y-y%width)*32+x-x%width
        starts[place] = [f'{bundle}/{start}', f'{tx//512}-{ty//512}']
    return starts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--write-index', action='store_true')
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    if args.download:
        with ThreadPoolExecutor(max_workers=4) as workers:
            list(workers.map(download, packs))
    index = json.loads((DATA / 'index.json').read_bytes())
    expected = {name: sha for pack in packs for name, _, sha in pack['files']}
    lookup = []
    count = total = 0
    for level, tier in enumerate(index['tiers']):
        lookup.append({})
        side = [2, 4, 16, 32][level]
        for key, length in sorted(tier.items()):
            data = (DATA / str(level) / (key + '.dat')).read_bytes()
            if len(data) != length or hashlib.sha256(data).hexdigest() != expected.pop(f'atlas/streets/{level}/{key}.dat'):
                raise ValueError((level, key))
            header = data[:4 * (side * side + 1)]
            table = struct.unpack('<' + 'I' * (side * side + 1), header)
            if table[0] != len(header) or table[-1] != length or sorted(table) != list(table):
                raise ValueError((level, key, 'offsets'))
            if level < 2:
                payload = header
            else:
                folder = args.output / revision / str(level) / key if args.output else None
                payload, files, size = partition(data, side, table, folder)
                count += files
                total += size
            lookup[level][key] = base64.b64encode(payload).decode()
    if expected or total >= 1_000_000_000:
        raise ValueError((list(expected)[:2], total))
    manifest = dict(version=revision, blocks=lookup, starts=arrivals(lookup[3]))
    if args.write_index:
        MANIFEST.write_bytes((json.dumps(manifest, separators=(',', ':')) + '\n').encode())
    if json.loads(MANIFEST.read_bytes()) != manifest:
        raise ValueError('Rebuild the directory with --write-index before publishing')
    if args.output:
        (args.output / 'NOTICE.txt').write_bytes((DATA / 'NOTICE.txt').read_bytes())
        (args.output / 'index.html').write_text('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/#atlas"><a href="/#atlas">日本风土志</a>', encoding='utf-8')
        (args.output / revision / 'index.json').write_bytes(MANIFEST.read_bytes())
    print(revision, count, 'files,', total, 'bytes, all archive digests verified')


if __name__ == '__main__':
    main()
