"""Draw the first view from whole buildings and roads across tile seams."""
import argparse
import json
import struct
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'android'))
from neighborhoods import PUBLIC, SOURCE, cut, windows


def collect(source, files, level, radius):
    index = json.loads((SOURCE / 'index.json').read_bytes())['tiers'][level]
    side = (2, 4, 16, 32)[level]
    table = struct.Struct(f'<{side * side + 1}I')
    total = 0
    seen = set()
    for bundle, cells in windows(level, radius).items():
        if str(bundle) not in index:
            continue
        raw = (source / str(level) / f'{bundle}.dat').read_bytes()
        assert len(raw) == index[str(bundle)]
        offsets = table.unpack_from(raw)
        for cell, boxes in cells.items():
            tile = raw[offsets[cell]:offsets[cell+1]]
            if not tile:
                continue
            x = bundle // 512 * side + cell % side
            y = bundle % 512 * side + cell // side
            for box in boxes:
                payload = cut(tile, [box], seen)
                if payload:
                    data = files[box[-1]]
                    data.extend(struct.pack('<BHHI', level, x, y, len(payload)))
                    data.extend(payload)
                    total += len(payload) + 9
    print(f'Tier {level}: {radius} m around {len(seen)} places, {total:,} bytes', flush=True)


def arrival(source, output, radius):
    files = defaultdict(bytearray)
    for level in [3, 2, 1, 0]:
        collect(source if level >= 2 else SOURCE, files, level, radius)
    output.mkdir(exist_ok=True, parents=True)
    places = json.loads((PUBLIC / 'atlas/gazetteer.json').read_bytes())['places']
    for code, *_ in places:
        (output / f'{code}.dat').write_bytes(b'KTA2' + files.get(code, b''))
    print(f'{len(files)} of {len(places)} places, {sum(map(len, files.values())):,} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=SOURCE)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--radius', type=int, default=580)
    args = parser.parse_args()
    arrival(args.source, args.output, args.radius)
