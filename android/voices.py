from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.work/android/voices'
sys.path.insert(0, str(ROOT / '.work/mobile/tools'))
import numpy as np
import soundfile as sf


def flac():
    local = Path(os.environ['LOCALAPPDATA']) / 'KotonohaShoin/toolchain/flac/flac.exe'
    if local.is_file():
        return local
    tool = shutil.which('flac')
    if not tool:
        raise FileNotFoundError('Install Xiph FLAC in PATH. See android/README.md.')
    return tool


def prepare():
    encoder = flac()
    CACHE.mkdir(exist_ok=True, parents=True)
    stamp = CACHE.parent / 'verified-flac1152.json'
    previous = json.loads(stamp.read_bytes()) if stamp.exists() else {}

    def convert(file):
        track = CACHE / file.with_suffix('.flac').name
        source = file.read_bytes()
        key = hashlib.sha256(source).hexdigest()
        record = previous.get(file.name)
        if record and record[0] == key and track.exists() and hashlib.sha256(track.read_bytes()).hexdigest() == record[1]:
            return file.name, record, track.stat().st_size
        with sf.SoundFile(io.BytesIO(source)) as raw:
            if raw.subtype != 'PCM_16':
                raise ValueError(f'Expected signed 16-bit PCM: {file}')
            samples, hz = raw.read(dtype='int16'), raw.samplerate
        # These tracks are mostly a single word. Smaller frames follow their short attacks and pauses.
        with tempfile.NamedTemporaryFile(dir=CACHE, suffix='.flac', delete=False) as f:
            temp = Path(f.name)
        try:
            subprocess.run([encoder, '-f', '--silent', '--no-padding', '--no-seektable', '-V', '-8ep', '-b', '1152',
                            '-o', temp, file], check=True)
            decoded, rate = sf.read(temp, dtype='int16')
            if hz != rate or not np.array_equal(samples, decoded):
                raise ValueError(f'Lossless test failed: {file}')
            temp.replace(track)
        finally:
            temp.unlink(missing_ok=True)
        return file.name, [key, hashlib.sha256(track.read_bytes()).hexdigest()], track.stat().st_size

    total = 0
    verified = {}
    files = sorted((ROOT / 'public/voices').glob('*.wav'))
    with ThreadPoolExecutor(max_workers=4) as pool:
        for name, record, size in pool.map(convert, files):
            verified[name] = record
            total += size
            if len(verified) % 1000 == 0:
                print('verified', len(verified), 'of', len(files), flush=True)
    with tempfile.NamedTemporaryFile(dir=CACHE.parent, delete=False) as f:
        f.write(json.dumps(verified).encode())
    Path(f.name).replace(stamp)
    print('PCM verified:', len(verified), 'tracks;', total, 'bytes')


if __name__ == '__main__':
    prepare()
