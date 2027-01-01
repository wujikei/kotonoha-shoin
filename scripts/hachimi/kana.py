"""Produce one gapless study track from the 46 checked, separately playable recordings."""
from pathlib import Path
import hashlib
import io
import json
import wave

ROWS = "あいうえお かきくけこ さしすせそ たちつてと なにぬねの はひふへほ まみむめも やゆよ らりるれろ わをん".split()


def store(folder, raw):
    stem = hashlib.sha256(raw).hexdigest()[:14]
    file = folder / (stem + ".wav")
    if file.exists():
        if file.read_bytes() != raw:
            raise ValueError(stem)
    else:
        file.write_bytes(raw)
    return stem


def assemble(keys, folder):
    pcm = bytearray()
    starts = []
    for row in ROWS:
        for letter in row:
            stem = keys[letter]
            assert keys[chr(ord(letter) + 96)] == stem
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
    keys["五十音・清音"] = store(folder, buffer.getvalue())
    Path("src/data/kanaCues.json").write_bytes((json.dumps(starts) + "\n").encode())
