"""Index the large neighbourhood ledgers by position, keeping every label and its draw order."""

import argparse
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def project(lng, lat):
    return (lng + 180) * 65536 / 360, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 32768


def divide(points):
    x, y = zip(*[p[0] for p in points])
    if len(points) <= 960:
        yield [math.floor(min(x)), math.floor(min(y)), math.ceil(max(x)), math.ceil(max(y))], points
        return
    axis = 0 if max(x) - min(x) >= max(y) - min(y) else 1
    points.sort(key=lambda p: p[0][axis])
    middle = len(points) // 2
    yield from divide(points[:middle])
    yield from divide(points[middle:])


def main(output, update):
    catalog = {}
    size = count = 0
    for file in sorted((ROOT / "public/atlas/venues").glob("*.json")):
        if file.stat().st_size < 700_000:
            continue
        entries = json.loads(file.read_bytes())
        chunks = catalog[file.stem] = []
        rows = [(project(row[2], row[3]), i, row) for i, row in enumerate(entries)]
        restored = [None] * len(entries)
        for i, (box, points) in enumerate(divide(rows)):
            chunks.append(box)
            records = [[n, row] for _, n, row in points]
            raw = json.dumps(records, separators=(",", ":"), ensure_ascii=False).encode()
            for n, row in json.loads(raw):
                x, y = project(row[2], row[3])
                assert box[0] <= x <= box[2] and box[1] <= y <= box[3]
                assert restored[n] is None
                restored[n] = row
            if output:
                output.mkdir(exist_ok=True, parents=True)
                (output / f"{file.stem}-{i}.json").write_bytes(raw)
            size += len(raw)
            count += len(records)
        assert restored == entries
    directory = ROOT / "src/atlas/venueCells.json"
    if update:
        directory.write_bytes((json.dumps(catalog, separators=(",", ":")) + "\n").encode())
    assert json.loads(directory.read_bytes()) == catalog, "Regenerate with --update"
    print("street labels:", len(catalog), "prefectures,", sum(map(len, catalog.values())), "cells,", count, "entries,", size, "bytes")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--output", type=Path)
    p.add_argument("--update", action="store_true")
    args = p.parse_args()
    main(args.output, args.update)
