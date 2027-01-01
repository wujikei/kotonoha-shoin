"""Use the approved individual sounds to make a continuous track for each kana table."""

import hashlib
import io
import json
import wave
from pathlib import Path

ROWS = "あいうえお かきくけこ さしすせそ たちつてと なにぬねの はひふへほ まみむめも やゆよ らりるれろ わをん".split()
VOICED = "がぎぐげご ざじずぜぞ だぢづでど ばびぶべぼ ぱぴぷぺぽ".split()
GLIDES = [[lead+v for v in "ゃゅょ"] for lead in "きしちにひみりぎじびぴ"]


def store(folder, raw):
    stem = hashlib.sha256(raw).hexdigest()[:14]
    file = folder / (stem + ".wav")
    if file.exists():
        if file.read_bytes() != raw:
            raise ValueError(stem)
    else:
        file.write_bytes(raw)
    return stem


def study_track(keys, folder, rows):
    pcm = bytearray()
    starts = []
    for row in rows:
        for letter in row:
            stem = keys[letter]
            assert keys["".join(chr(ord(c)+96) for c in letter)] == stem
            with wave.open(str(folder / (stem + ".wav")), "rb") as audio:
                assert audio.getparams()[:3] == (1, 2, 24000)
                starts.append(round(len(pcm) / 48))
                pcm.extend(audio.readframes(audio.getnframes()))
                pcm.extend(bytes(280 * 48))
        pcm.extend(bytes(330 * 48))
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as audio:
        audio.setparams((1, 2, 24000, 0, "NONE", ""))
        audio.writeframes(pcm)
    return store(folder, buffer.getvalue()), starts


def assemble(keys, folder):
    tracks = {}
    tracks["五十音・清音"], starts = study_track(keys, folder, ROWS)
    Path("src/data/kanaCues.json").write_bytes((json.dumps(starts) + "\n").encode())
    variants = {}
    for label,rows in [("濁音", VOICED), ("拗音", GLIDES)]:
        tracks["五十音・"+label], variants[label] = study_track(keys, folder, rows)
    Path("src/data/variantCues.json").write_bytes((json.dumps(variants,ensure_ascii=False) + "\n").encode())
    return tracks
