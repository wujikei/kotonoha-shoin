from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.work/android/voices'
CACHE.mkdir(exist_ok=True, parents=True)
sys.path.insert(0, str(ROOT / '.work/mobile/tools'))
import numpy as np
import soundfile as sf

def convert(file):
    track = CACHE / file.with_suffix('.flac').name
    key = hashlib.sha256(file.read_bytes()).hexdigest()
    record = previous.get(file.name)
    if record and record[0] == key and track.exists() and hashlib.sha256(track.read_bytes()).hexdigest() == record[1]:
        return file.name, record, track.stat().st_size
    samples, hz = sf.read(file, dtype='int16')
    assert sf.info(file).subtype == 'PCM_16', file
    temp = track.with_suffix('.writing')
    sf.write(temp, samples, hz, format='FLAC', subtype='PCM_16', compression_level=1)
    decoded, rate = sf.read(temp, dtype='int16')
    if hz != rate or not np.array_equal(samples, decoded):
        raise ValueError(f'Lossless test failed: {file}')
    temp.replace(track)
    return file.name, [key,hashlib.sha256(track.read_bytes()).hexdigest()], track.stat().st_size

if __name__ == '__main__':
    stamp = CACHE.parent / 'verified.json'
    previous = json.loads(stamp.read_bytes()) if stamp.exists() else {}
    total = 0
    verified = {}
    files = sorted((ROOT / 'public/voices').glob('*.wav'))
    with ThreadPoolExecutor(max_workers=5) as pool:
        for name, record, size in pool.map(convert, files):
            verified[name] = record
            total += size
            if len(verified) % 2000 == 0:
                print('verified', len(verified), 'of', len(files), flush=True)
    stamp.write_text(json.dumps(verified), encoding='utf-8')
    print('PCM verified:', len(verified), 'tracks;', total, 'bytes')
