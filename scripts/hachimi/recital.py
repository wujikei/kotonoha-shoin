"""Publish narration only when every paragraph of the chosen edition is present."""

import argparse
import hashlib
import io
import json
import struct
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

from lexicon import store
from master import MS, RATE, prepare_clip
from planning import read
from recite import source, plan


def digest(data):
    return hashlib.sha256(data).hexdigest()


def seekable(data):
    # A streaming player otherwise has to probe the far end even for a short backward jump.
    frames = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "a", "-show_packets",
        "-show_entries", "packet=pts,pos,duration", "-of", "json", "-i", "pipe:0",
    ], input=data))["packets"]
    start = int(frames[0]["pos"])
    if data[:5] != b"fLaC\0" or data[5:8] != b"\0\0\x22" or start <= 42:
        raise ValueError("Expected a FLAC stream with a comment block")
    points = b"".join(struct.pack(">QQH", int(row["pts"]), int(row["pos"]) - start, int(row["duration"]))
                      for row in frames[::5])
    return data[:42] + b"\x03" + len(points).to_bytes(3, "big") + points + data[42:]


def album(destination, book, pages, script, winners, approved):
    chapters = [[] for _ in pages]
    for key, data in script.items():
        base, pn, ln, part = data["at"].rsplit("-", 3)
        if base != book:
            raise ValueError(data["at"])
        chapters[int(pn)].append((int(ln), int(part), key, data["gap"]))
    result = []
    for n, (page, rows) in enumerate(zip(pages, chapters, strict=True)):
        paragraphs = [i for i, p in enumerate(page["lines"]) if p != "＊"]
        starts, lines, clips, phrases = [], [], [], []
        ms = 0
        for ln, part, key, rest in sorted(rows):
            if key not in winners and key not in approved:
                raise KeyError((book, n, ln, key))
            take = approved[key] if key in approved else winners[key][1]
            # A printed line can end mid-word. Slice one mastered take without adding a breath.
            span = take if isinstance(take, dict) else {}
            path = Path(span["file"]) if span else Path(take, key + ".wav")
            clip, _ = prepare_clip(path)
            if len(clip) % MS:
                raise ValueError(path)
            if span:
                duration = len(clip) // MS
                start, end = span.get("start", 0), span.get("end", duration)
                if not 0 <= start < end <= duration:
                    raise ValueError((path, start, end, duration))
                clip = clip[start * MS:end * MS]
                if end < duration:
                    rest = 0
            if part == 0:
                if lines and ln > lines[-1] + 1:
                    clips.append(np.zeros(600 * MS, dtype="float32"))
                    ms += 600
                starts.append(ms)
                lines.append(ln)
            phrases.append([ms, ln, script[key]["offset"]])
            clips.append(clip)
            # The master already includes a lead and tail. Keep short phrase breaks inside the sentence.
            gap = max(0, rest - 160)
            clips.append(np.zeros(gap * MS, dtype="float32"))
            ms += len(clip) // MS + gap
        if not lines or lines != paragraphs:
            raise ValueError((book, n, lines, paragraphs))
        if n + 1 < len(pages) and pages[n+1].get("start"):
            clips.append(np.zeros(580 * MS, dtype="float32"))
            ms += 580
        y = np.concatenate(clips)
        if not np.all(np.isfinite(y)) or not 0.01 < np.abs(y).max() < 1:
            raise ValueError((book, n, "invalid, silent or clipped"))
        pcm = np.round(y * 32767).astype("<i2")
        audio = io.BytesIO()
        sf.write(audio, pcm, RATE, format="FLAC", subtype="PCM_16", compression_level=1.0)
        data = seekable(audio.getvalue())
        decoded, rate = sf.read(io.BytesIO(data), dtype="int16")
        if rate != RATE or len(pcm) != ms * MS or not np.array_equal(pcm, decoded):
            raise ValueError((book, n, "non-lossless"))
        name = digest(data)[:20]
        output = destination / (name + ".flac")
        if not output.exists() or output.read_bytes() != data:
            output.write_bytes(data)
        result.append(dict(voice=name, starts=starts, lines=lines, length=ms, phrases=phrases))
    return result


def publish(args):
    root = args.root.resolve()
    dest = root / "public/recitals" / args.volume
    dest.mkdir(exist_ok=True, parents=True)
    manifest = root / "src/data/recitals.json"
    config = json.loads(manifest.read_bytes()) if manifest.exists() else {}
    for book in args.books:
        script = read("scripts/" + book)
        if script != plan(root, book):
            raise ValueError(f"Printed edition or reading guide changed: {book}")
        winners = read("scripts/" + args.takes)
        manual = Path("scripts", "approved-" + book + ".json")
        approved = json.loads(manual.read_bytes()) if manual.is_file() else {}
        pages = source(root, book)
        tracks = album(dest, book, pages, script, winners, approved)
        text = "\n".join(s for page in pages for s in page["lines"])
        config[book] = dict(volume=args.volume, edition=digest(text.encode("utf8")), pages=tracks)
        print(book, len(tracks), "pages,", sum(len(t["lines"]) for t in tracks), "paragraphs,",
              round(sum(t["length"] for t in tracks) / 60000, 1), "min", flush=True)
    store(manifest.parent, manifest.stem, config)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--volume", choices=["first", "folk", "fairy", "train"], required=True)
    parser.add_argument("--takes", required=True)
    parser.add_argument("books", nargs="+")
    publish(parser.parse_args())
