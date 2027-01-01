"""Give a shortlist of ambiguous names and short words several readings for the listening desk."""

import argparse
import json
import shutil
from pathlib import Path

from anchors import katakana
from planning import read, save


def prompts():
    prompts = json.loads(Path(__file__).with_name("direction.json").read_bytes())
    shots = {}
    for key, row in read("targets").items():
        target = row["target"]
        if target not in prompts and "ぢ" not in target:
            continue
        syllables = target.replace("ぢ", "じ")
        kat = katakana(syllables)
        choices = (
            prompts.get(target, []) + [kat, syllables, f"「{kat}」", f"「{syllables}」", f"『{kat}』"]
        )[:5]
        for index, text in enumerate(choices):
            shots[f"{index}-{key}"] = text + ("、" if row["reading"].endswith("、") else "。")
    save("directions", shots)
    print(len(shots), "directed takes")


def group(folder):
    for path in Path(folder).glob("*.wav"):
        i, name = path.name.split("-", 1)
        dest = Path(folder + i)
        dest.mkdir(exist_ok=True)
        shutil.copyfile(path, dest / name)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--group")
    args = ap.parse_args()
    if args.group:
        group(args.group)
    else:
        prompts()
