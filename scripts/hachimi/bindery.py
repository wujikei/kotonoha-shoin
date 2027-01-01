"""Make seekable, individually decodable dictionary recordings and small lookup tables."""

import argparse
import hashlib
import io
import json
import os
import re
from pathlib import Path

import numpy as np
import soundfile as sf
from lexicon import VOLUMES, dictionary, in_volume, normalized, store
from master import RATE, prepare_clip
from planning import read


def flac(path):
    samples, _ = prepare_clip(path)
    pcm = np.round(samples * 32767).astype(np.int16)
    if not np.isfinite(samples).all() or not 0.01 < np.abs(samples).max() < 1 or pcm.size <= 2000:
        raise ValueError(path)
    out = io.BytesIO()
    sf.write(out, pcm, RATE, format="FLAC", subtype="PCM_16", compression_level=1.0)
    out.seek(0)
    decoded, rate = sf.read(out, dtype="int16")
    if rate != RATE or not np.array_equal(pcm, decoded):
        raise ValueError(("not lossless", path))
    return out.getvalue()


def assemble(items, selected, group, destination):
    destination.mkdir(exist_ok=True, parents=True)
    rows = {}
    clips = []
    batch = bytearray()
    size = 0

    def flush():
        nonlocal size
        if not batch:
            return
        stem = hashlib.sha256(batch).hexdigest()[:16]
        file = destination / (stem + ".dat")
        if not file.exists() or file.read_bytes() != batch:
            tmp = file.with_suffix(".tmp")
            tmp.write_bytes(batch)
            os.replace(tmp, file)
        for text, offset, length in clips:
            rows[text] = [group + stem, offset, length]
        size += len(batch)
        clips.clear()
        batch.clear()

    keys = sorted(items, key=lambda k: items[k]["reading"])
    if not set(keys) <= selected.keys():
        raise ValueError(("missing", list(set(keys) - selected.keys())[:6]))
    for i, k in enumerate(keys):
        name = selected[k][1]
        path = Path(name, k + ".wav")
        audio = flac(path)
        if len(batch) + len(audio) > 1024 * 1024:
            flush()
        clips.append((items[k]["reading"], len(batch), len(audio)))
        batch.extend(audio)
        if i % 2000 == 1999:
            print("bound", i + 1, size, flush=True)
    flush()
    print("verified", group, len(rows), size)
    return rows


def bucket(text):
    value = 0
    for c in text:
        value = (value * 31 + ord(c)) & 255
    return value


def index(root, groups):
    jobs = read_file(root / ".work/vox/plan.json")
    labels = {}
    for key in jobs:
        if re.fullmatch(r"[ぁ-ゖァ-ヶ・ー]+", key):
            text = normalized(key)
            if text and (text not in labels or text == key):
                labels[text] = key
    catalog = {}
    for group in groups:
        rows = read("reference/index-" + group)
        for k, (file, start, length) in rows.items():
            if file[0] != group or k in labels or k in catalog:
                raise ValueError(k)
            catalog[k] = [file, start, length]
    words = 0
    missing = set()
    for kind, head, reading in dictionary(root):
        words += 1
        text = normalized(reading)
        if reading in jobs:
            continue
        if text in labels:
            catalog[text] = labels[text]
        elif text not in catalog:
            missing.add(text)
    print("forms", words, "keys", len(catalog), "remaining", len(missing))
    if missing and set(groups) == set(VOLUMES):
        raise ValueError(sorted(missing)[:10])
    out = root / "public/word-audio"
    out.mkdir(exist_ok=True, parents=True)
    shards = [{} for _ in range(256)]
    for key in sorted(catalog):
        shards[bucket(key)][key] = catalog[key]
    revisions = []
    for n, shard in enumerate(shards):
        store(out, str(n), shard)
        revisions.append(hashlib.sha256((out / f"{n}.json").read_bytes()).hexdigest()[:12])
    store(root / "src/data", "wordAudio", revisions)


def read_file(name):
    return json.loads(name.read_bytes())


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--root", type=Path, required=True)
    p.add_argument("--bind", choices=VOLUMES)
    p.add_argument("--retakes", type=Path, help="Append replacement blocks for these take IDs only")
    p.add_argument("--index", nargs="*", choices=VOLUMES)
    a = p.parse_args()
    if a.retakes and not a.bind:
        p.error("--retakes requires --bind")
    if a.bind:
        bank = read("reference/items")
        subset = {k: r for k, r in bank.items() if in_volume(k, r["reading"]) == a.bind}
        selection = read("reference/best-" + a.bind)
        rows = {}
        if a.retakes:
            rows = read("reference/index-" + a.bind)
            if rows.keys() != {r["reading"] for r in subset.values()}:
                raise ValueError("Word list changed; rebind the complete volume")
            subset = {k: subset[k] for k in read_file(a.retakes)}
        rows.update(assemble(subset, selection, a.bind, a.root / "public/diction" / a.bind))
        store(Path("reference"), "index-" + a.bind, rows)
    if a.index is not None:
        index(a.root, a.index)
