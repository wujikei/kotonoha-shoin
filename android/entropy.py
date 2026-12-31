"""Repack JPEG scans for the APK; leave every coefficient and metadata marker intact."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import zlib

from volumes import CACHE, PUBLIC, internal, selections, sha

ORDER = Path(__file__).with_name('woodblock.scans')
DEST = CACHE / ('scans-' + sha(ORDER)[:12])


def jpegtran():
    local = Path(os.environ['LOCALAPPDATA']) / 'KotonohaShoin/toolchain/jpeg/jpegtran.exe'
    for tool in (local, shutil.which('jpegtran'), Path('C:/libjpeg-turbo64/bin/jpegtran.exe')):
        if tool and Path(tool).is_file():
            return tool
    raise FileNotFoundError('Install libjpeg-turbo jpegtran in PATH. See android/README.md.')


def prepare_prints(covers):
    tool = jpegtran()
    DEST.mkdir(exist_ok=True, parents=True)
    manifest = DEST / 'verified.json'
    previous = json.loads(manifest.read_bytes()) if manifest.is_file() else {}

    def transform(data, *opts):
        return subprocess.run([tool, '-copy', 'all', *opts], input=data, stdout=subprocess.PIPE, check=True).stdout

    def repack(path):
        name = path.relative_to(PUBLIC).as_posix()
        original = path.read_bytes()
        key = hashlib.sha256(original).hexdigest()
        target = DEST / (key + '.jpg')
        # MPF offsets can point into a second image, which a single-frame repack would discard.
        if previous.get(key) == key or b'MPF\0' in original or not original.endswith(b'\xff\xd9'):
            return name, path, key, key
        if previous.get(key) and target.is_file() and sha(target) == previous[key]:
            return name, target, key, previous[key]
        packed = transform(original, '-progressive', '-optimize')
        if name.startswith(('atlas/prints/', 'facsimile/', 'prints/')) and len(original) > 300_000:
            # The extra pass groups the line work separately from fine paper grain. One-channel prints
            # cannot use this three-component order and keep the standard progressive candidate.
            trial = subprocess.run([tool, '-copy', 'all', '-scans', ORDER.name, '-optimize'],
                                   cwd=ORDER.parent, input=original, capture_output=True)
            candidates = [original, packed]
            if trial.returncode == 0:
                candidates.append(trial.stdout)
            packed = min(candidates, key=lambda data: len(zlib.compress(data, 6)))
            if packed is original:
                return name, path, key, key
        elif len(packed) >= len(original):
            return name, path, key, key
        # Returning both streams to the same scan order compares more than RGB, including the quantized DCT.
        if transform(original) != transform(packed):
            raise ValueError(f'JPEG coefficients or markers changed: {name}')
        with tempfile.NamedTemporaryFile(dir=DEST, delete=False) as f:
            f.write(packed)
        Path(f.name).replace(target)
        return name, target, key, hashlib.sha256(packed).hexdigest()

    originals = sorted(p for p in PUBLIC.rglob('*.jpg') if internal(p.relative_to(PUBLIC).as_posix(), covers))
    scans, verified = {}, {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for name, path, key, digest in pool.map(repack, originals):
            scans[name] = path
            verified[key] = digest
            if len(scans) % 100 == 0:
                print('Verified JPEG scans:', len(scans), 'of', len(originals), flush=True)
    with tempfile.NamedTemporaryFile(dir=DEST, delete=False) as f:
        f.write(json.dumps(verified).encode())
    Path(f.name).replace(manifest)
    print('JPEG scans verified:', len(scans))
    return scans


if __name__ == '__main__':
    prepare_prints(set(selections()[0]))
