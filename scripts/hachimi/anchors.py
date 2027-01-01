"""Record minimal pairs in context before isolating the final mora."""

import argparse
import re
from pathlib import Path

import numpy as np
import soundfile as sf
from planning import read, save


def katakana(s):
    return "".join(chr(ord(c) + 96) if "ぁ" <= c <= "ゖ" else c for c in s)


def create(letters):
    entries = {}
    rows = read("targets")
    for k, row in rows.items():
        s = row["target"]
        if s not in letters:
            continue
        t = katakana(s)
        for n, prompt in enumerate(
            [
                f"あ、{s}。",
                f"{t}、{t}。",
                f"次は、{s}。",
                f"つぎわ、{t}。",
                f"はい、{s}。",
                f"{s}。{s}。",
                f"平仮名の、{s}。",
                f"『{t}』、{t}。",
                f"これは、{t}。",
                f"ん、{s}。",
            ]
        ):
            entries[f"t{n}-{k}"] = prompt
    save("pairs", entries)
    print(len(entries), "minimal-pair recordings")


def clips(directory):
    saved = {}
    for file in Path(directory).glob("*.wav"):
        tag, k = file.stem.split("-", 1)
        assert re.fullmatch("t[0-9]+", tag)
        dest = Path(directory + tag, k + ".wav")
        y, rate = sf.read(file, dtype="float32")
        assert rate == 24000
        rms = np.sqrt(np.mean(y[: len(y) // 120 * 120].reshape(-1, 120) ** 2, axis=1))
        main = np.flatnonzero(rms > max(0.001, rms.max() * 0.04))
        if not main.size:
            continue
        # Require a clean break before the consonant, keeping the quiet lead-in.
        holes = np.flatnonzero((np.diff(main) > 10) & (main[1:] <= main[-1] - 18) & (main[1:] > main[0] + 15))
        if not holes.size:
            continue
        split = holes[-1]
        last = main[split + 1]
        if not 19 <= main[-1] - last <= 110:
            continue
        start = min((main[split] + last) // 2, main[split] + 9)
        dest.parent.mkdir(exist_ok=True)
        sf.write(dest, y[start * 120 :], rate, subtype="FLOAT")
        saved[tag] = saved.get(tag, 0) + 1
    print(directory, saved)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--split")
    ap.add_argument("letters", nargs="*")
    args = ap.parse_args()
    if args.split:
        clips(args.split)
    elif args.letters:
        create(set(args.letters))
    else:
        ap.error("provide space-separated kana or --split TAKES")
