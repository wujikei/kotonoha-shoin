"""Verify all lookup paths and FLAC slices without the speech production environment."""

import argparse
import hashlib
import io
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

from hachimi.lexicon import VOLUMES, dictionary, normalized

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
DATA = ROOT / "src/data"


def read(file):
    return json.loads(file.read_bytes())


def index():
    speech = read(DATA / "speech.json")
    for n in range(32):
        speech.update(read(DATA / f"extraSpeech/{n}.json"))
    revisions = read(DATA / "wordAudio.json")
    assert len(revisions) == 256
    rows = {}
    for n, revision in enumerate(revisions):
        raw = (PUBLIC / f"word-audio/{n}.json").read_bytes()
        assert hashlib.sha256(raw).hexdigest()[:12] == revision, n
        for key, value in json.loads(raw).items():
            bucket = 0
            for c in key:
                bucket = (bucket * 31 + ord(c)) & 255
            assert bucket == n and key not in rows, key
            if isinstance(value, str):
                assert value in speech, value
            rows[key] = value
    return speech, rows


def verify(complete, decode):
    if decode:
        sys.path.insert(0, str(ROOT / ".work/mobile/tools"))
        import soundfile as sf

    def inspect(clip, key):
        assert clip[:4] == b"fLaC" and clip[4] & 127 == 0, key
        stream = int.from_bytes(clip[18:26], "big")
        frames = stream & ((1 << 36) - 1)
        assert (stream >> 44, (stream >> 41) & 7, (stream >> 36) & 31) == (24000, 0, 15), key
        assert frames > 2000, key
        if decode:
            pcm, rate = sf.read(io.BytesIO(clip), dtype="int16")
            assert len(pcm) == frames and rate == 24000 and pcm.ndim == 1, key
            assert hashlib.md5(pcm.astype("<i2").tobytes()).digest() == clip[26:42], key
        return frames

    speech, rows = index()
    revised = read(DATA / "pronunciation.json")
    assert {f.stem for f in (PUBLIC / "pronunciation").glob("*.flac")} == set(revised.values())
    for key, stem in revised.items():
        assert isinstance(rows.get(key), list) and normalized(key) == key, key
        audio = (PUBLIC / "pronunciation" / (stem + ".flac")).read_bytes()
        assert hashlib.sha256(audio).hexdigest()[:20] == stem, key
        inspect(audio, key)
    print(len(revised), "standalone corrections")
    counts, missing = Counter(), set()
    for kind, _, term in dictionary(ROOT):
        counts[kind] += 1
        if term not in speech and normalized(term) not in rows:
            missing.add(normalized(term))
    print(f"{sum(counts.values())} dictionary readings; {len(missing)} distinct readings pending")
    if complete and missing:
        raise ValueError(sorted(missing)[:8])

    blocks = defaultdict(list)
    for key, value in rows.items():
        if isinstance(value, str):
            continue
        block, offset, length = value
        assert block[0] in VOLUMES and re.fullmatch(r"[0-9a-f]{16}", block[1:]), value
        blocks[block].append((offset, length, key))
    totals = Counter()
    samples = 0
    for block, cuts in sorted(blocks.items()):
        file = PUBLIC / "diction" / block[0] / (block[1:] + ".dat")
        raw = file.read_bytes()
        assert hashlib.sha256(raw).hexdigest()[:16] == block[1:], file
        end = 0
        for offset, length, key in sorted(cuts):
            assert end <= offset and 42 < length <= len(raw) - offset, key
            end = offset + length
            clip = raw[offset:end]
            frames = inspect(clip, key)
            totals[block[0]] += 1
            samples += frames
    print(f"{sum(totals.values())} independent FLAC clips, {samples / 24000:.1f} s, {len(blocks)} blocks", dict(totals))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--complete", action="store_true", help="Require a recording for every form")
    parser.add_argument("--decode", action="store_true", help="Recompute every FLAC STREAMINFO PCM checksum")
    args = parser.parse_args()
    verify(args.complete, args.decode)
