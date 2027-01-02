"""Prepare the same annotated lines used by the site. Only copy complete, checked FLACs."""
import argparse
import hashlib
import json
import re
import subprocess
from difflib import SequenceMatcher
from pathlib import Path

import io

import numpy as np
import soundfile as sf

from bindery import flac
from lexicon import store
from planning import hira, only, read
from recite import parse

RUBY = re.compile(r"([一-龯々]+)\[([ぁ-ゖー]+)]")


def script(root, name):
    raw = subprocess.check_output(["node", "scripts/studio-lines.mjs", name], cwd=root)
    rows = {}
    for at, line in json.loads(raw).items():
        if isinstance(line, dict):
            word, reading = line["word"], line["reading"]
            target = reading.replace("を", "お")
            stamp = hashlib.sha256((word + ":" + target).encode()).hexdigest()
            rows["b"+stamp[:16]] = {"at": at, "speak": word + "。", "label": line.get("label", word),
                                    "kana": target + "。", "target": target}
            continue
        text = RUBY.sub(r"\1", line)
        expected = hira(RUBY.sub(r"\2", line))
        if "[" in expected or re.search(r"[一-龯々]", expected):
            raise ValueError((at, line, expected))
        parsed = "".join(t[1] for t in parse(text))
        printed = only(expected)
        reading = list(printed)
        for op, i, j, a, b in SequenceMatcher(None, printed, parsed, autojunk=False).get_opcodes():
            if op == "replace" and j-i == b-a:
                for k in range(j-i):
                    if (printed[i+k], parsed[a+k]) in (("は", "わ"), ("へ", "え")):
                        reading[i+k] = parsed[a+k]
        it = iter(reading)
        kana = "".join(next(it) if only(c) else c for c in expected).replace("を", "お")
        target = only(kana)
        if parsed != target:
            print(at, text, target, "vs", parsed)
        stamp = hashlib.sha256((text + ":" + target).encode()).hexdigest()
        rows.setdefault("b"+stamp[:16], {"at": at, "speak": text, "kana": kana, "target": target})
    Path("scripts").mkdir(exist_ok=True)
    store(Path("scripts"), name, rows)
    print(name, "lines", len(rows), "longest", max(len(item["target"]) for item in rows.values()))


def wave(data):
    samples, rate = sf.read(io.BytesIO(data), dtype="float32")
    power = samples ** 2
    span = len(samples)
    levels = np.array([power[i * span // 100:(i + 1) * span // 100].mean() ** .5 for i in range(100)])
    return [round(span * 1000 / rate)] + np.rint(levels * 255 / max(.002, levels.max())).astype(int).tolist()


def finish(root, name, take):
    rows = read("scripts/" + name)
    selected = read("scripts/" + take + "-takes")
    manual = Path("scripts/approved-" + name + ".json")
    if manual.exists():
        selected.update(json.loads(manual.read_bytes()))
    dest = root / "public/oral"
    dest.mkdir(exist_ok=True)
    index = {}
    waves = {}
    for key, value in rows.items():
        chosen = selected[key]
        directory = chosen if isinstance(chosen, str) else chosen[1]
        data = flac(Path(directory, key + ".wav"))
        code = hashlib.sha256(data).hexdigest()[:20]
        (dest / (code + ".flac")).write_bytes(data)
        label = value.get("label", value["speak"])
        if (name == "scene" or (name == "sequel" and value["at"].endswith(("-you", "-cue")))
                or (name == "post" and value["at"].endswith("-word"))):
            waves[label] = wave(data)
        if index.setdefault(label, code) != code:
            raise ValueError(value)
    if waves:
        store(root / "src/data", name + "Waves", waves)
    store(root / "src/data", name + "Speech", index)
    print(name, len(index), "lossless clips")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--take")
    args = parser.parse_args()
    if args.take:
        finish(args.root, args.name, args.take)
    else:
        script(args.root, args.name)
