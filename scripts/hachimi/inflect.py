"""Audition multiple whole HachiMic takes of the same words; measure the actual published audio."""
import argparse
import hashlib
import io
import json
from pathlib import Path

import numpy as np
import soundfile as sf

from bindery import flac
from choose import entries
from lexicon import store
from planning import read

SCRIPTS = Path("scripts")


def prepare():
    prompts, targets = {}, {}
    for line in read("scripts/intonation").values():
        for i, punctuation in enumerate(("。", "？", "！", "……", "……？", "……！", "！", "？")):
            key = line["at"] + str(i)
            text = line["speak"] if i < 6 else line["kana"]
            prompts[key] = text + punctuation
            targets[key] = line
    store(SCRIPTS, "contours", prompts)
    store(SCRIPTS, "contour-text", targets)
    print(len(prompts), "prosody variants")


def measure(data):
    import parselmouth

    samples, rate = sf.read(io.BytesIO(data), dtype="float64")
    sound = parselmouth.Sound(samples, sampling_frequency=rate)
    pitch = sound.to_pitch_ac(time_step=.01, pitch_floor=135, pitch_ceiling=620)
    # An unvoiced mora has no measurable pitch. Leave a gap rather than inferring a melody.
    curve = np.rint(pitch.selected_array["frequency"]).astype(int)
    f0 = np.flatnonzero(curve)
    if len(f0) < 7:
        raise ValueError("Too little voiced speech")
    step = min(8, len(f0)//3)
    prior, last = curve[f0[-2*step:-step]], curve[f0[-step:]]
    tail = round(float(12 * np.log2(np.median(last) / np.median(prior))), 1)
    return {
        "id": hashlib.sha256(data).hexdigest()[:20],
        "ms": round(sound.duration*1000),
        "offset": round(pitch.x1*1000),
        "pitch": curve.tolist(),
        "tail": tail,
    }


def analyse(names):
    rows = {}
    for name in names:
        voice = {k:round(sum(s)/len(s), 3) for k, *s in entries(name,"voice")}
        for key, heard, _, _, target, scores in entries(name,"checks"):
            try:
                clip = measure(flac(Path(name, key+".wav")))
            except ValueError:
                continue
            rows[name+"/"+key]=[heard,target,voice[key],clip["ms"],clip["tail"],scores[0],clip["pitch"]]
    store(SCRIPTS, "inflection-review", rows)
    print(len(rows),"analysed")


def publish(path, root):
    selected = json.loads(path.read_bytes())
    prompts = read("scripts/contour-text")
    names = {line["at"] for line in prompts.values()}
    if set(selected)!=names:
        raise ValueError("Missing or extra pairs")
    dest = root / "public/inflection"
    dest.mkdir(parents=True, exist_ok=True)
    data = {}
    index = {}
    for line, pair in selected.items():
        a,b=pair
        if a==b:
            raise ValueError(line)
        index[line]=[]
        for take in pair:
            name, key=take.split("/")
            if prompts[key]["at"]!=line:
                raise ValueError(take)
            audio = flac(Path(name,key+".wav"))
            item = measure(audio)
            if item["id"] in data:
                raise ValueError(take)
            data[item["id"]]=audio
            index[line].append(item)
    for stamp, audio in data.items():
        (dest / (stamp+".flac")).write_bytes(audio)
    store(root / "src/data", "inflection", index)
    print(len(data), "lossless recordings", sum(map(len, data.values())), "bytes")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    commands=parser.add_mutually_exclusive_group(required=True)
    commands.add_argument("--prepare", action="store_true")
    commands.add_argument("--analyse", nargs="+")
    commands.add_argument("--publish", type=Path)
    parser.add_argument("--root",type=Path)
    args=parser.parse_args()
    if args.prepare:
        prepare()
    elif args.analyse:
        analyse(args.analyse)
    else:
        publish(args.publish, args.root)
