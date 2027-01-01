"""Retain whole OSM shapes near each city point, without a second, simplified street database."""
from collections import defaultdict
import io
import json
import math
import struct
import zlib

from volumes import CACHE, PUBLIC

SOURCE = PUBLIC / 'atlas/streets'
DEST = CACHE / 'centres'
RADIUS = 420


def windows(level, metres=RADIUS):
    groups = defaultdict(lambda: defaultdict(list))
    span = (64, 32, 8, 4)[level]
    unit = (512, 1024, 2048, 4096)[level]
    side = 128 // span
    extra = .15 * span if level == 3 else 0
    gazetteer = json.loads((PUBLIC / 'atlas/gazetteer.json').read_bytes())
    for code, _, _, _, _, lng, lat, _ in gazetteer['places']:
        x = (lng + 180) * 65536 / 360
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 32768
        radius = metres / (611.496 * math.cos(math.radians(lat)))
        reach = radius + extra
        for a in range(int((x-reach)/span), int((x+reach)/span)+1):
            for b in range(int((y-reach)/span), int((y+reach)/span)+1):
                bundle = (a//side) * 512 + b//side
                cell = (b%side) * side + a%side
                u, v = x - (a+.5)*span, y - (b+.5)*span
                groups[bundle][cell].append(((u-radius)*unit, (u+radius)*unit,
                                             (v-radius)*unit, (v+radius)*unit, code))
    return groups


def cut(data, boxes, seen):
    raw = zlib.decompress(data)
    values = memoryview(raw).cast('h')
    saved = bytearray()
    first = 0
    while first < len(values):
        last = first + 4 + 2*values[first]
        x = left = right = values[first+4]
        y = top = bottom = values[first+5]
        for i in range(first+6, last, 2):
            x += values[i]
            y += values[i+1]
            if x < left: left = x
            if x > right: right = x
            if y < top: top = y
            if y > bottom: bottom = y
        keep = False
        for west, east, north, south, code in boxes:
            if right >= west and left <= east and bottom >= north and top <= south:
                keep = True
                seen.add(code)
        if keep:
            saved.extend(raw[first*2:last*2])
        first = last
    assert first == len(values)
    return zlib.compress(saved, 9) if saved else b''


def pack(level):
    folder = DEST / str(level)
    folder.mkdir(exist_ok=True, parents=True)
    result = {}
    seen = set()
    side = 16 if level == 2 else 32
    header = struct.Struct(f'<{side*side+1}I')
    for bundle, cells in sorted(windows(level).items()):
        source = SOURCE / str(level) / f'{bundle}.dat'
        if not source.exists(): continue
        data = source.read_bytes()
        offsets = header.unpack_from(data)
        dest = io.BytesIO()
        dest.write(bytes(header.size))
        table = []
        for i in range(side*side):
            table.append(dest.tell())
            if i in cells and offsets[i] != offsets[i+1]:
                dest.write(cut(data[offsets[i]:offsets[i+1]], cells[i], seen))
        length = dest.tell()
        if length == header.size: continue
        dest.seek(0)
        dest.write(header.pack(*table, length))
        name = folder / source.name
        name.write_bytes(dest.getbuffer())
        result[str(bundle)] = length
    print('Inner streets', level, len(seen), 'places', sum(result.values()), 'bytes', flush=True)
    return result


def prepare_centres():
    index = json.loads((SOURCE / 'index.json').read_bytes())
    for level in [2, 3]:
        index['tiers'][level] = pack(level)
    index['radius'] = RADIUS
    (DEST / 'index.json').write_text(json.dumps(index, separators=(',', ':')), 'utf8')


if __name__ == '__main__':
    prepare_centres()
