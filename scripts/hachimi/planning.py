"""Write the repeatable Japanese scripts for offline generation and listening checks."""

import argparse
import json
import re
from pathlib import Path


def read(name):
    return json.loads(Path(name + ".json").read_bytes())


def save(name, rows):
    Path(name + ".json").write_text(json.dumps(rows, ensure_ascii=False), "utf8")


def hira(text):
    return "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヴ" else c for c in text)


def only(text):
    return re.sub("[^ぁ-ゖー]", "", hira(text))


def end(text):
    return text if text.endswith(("。", "？", "！")) else text + "。"


def create(plan):
    rows = {}
    for label, item in plan.items():
        k = item["id"]
        target = only(item["reading"]).replace("を", "お")
        if k in rows:
            assert rows[k]["target"] == target
            continue
        reading = hira(item["expected"]).replace("（", "、").replace("）", "")
        if not target or len(only(reading)) != len(target):
            raise ValueError((label, reading, target))
        rows[k] = {
            "label": label,
            "reading": reading,
            "target": target,
            "speak": item["text"],
            "core": item["core"],
            "book": "part" in item,
        }
    return rows


if __name__ == "__main__":
    from parts import prepare, sounds

    p = argparse.ArgumentParser()
    p.add_argument("--work", type=Path, required=True)
    a = p.parse_args()
    rows = create(json.loads((a.work / "plan.json").read_bytes()))
    joins = {}
    clips = {}
    for key, row in rows.items():
        pieces = prepare(row)
        if len(pieces) == 1:
            clips[key] = row
            continue
        joins[key] = []
        for n, part in enumerate(pieces):
            stem = key + "-" + str(n)
            joins[key].append(stem)
            clips[stem] = part
    save("targets", clips)
    save("joins", joins)
    for name, lo, hi in [("short", 1, 12), ("phrase", 13, 22), ("scene", 23, 40), ("story", 41, 96)]:
        group = {k: v for k, v in clips.items() if lo <= len(v["target"]) <= hi}
        for variant in ["hira", "print"]:
            save(name + "-" + variant, {k: sounds(v, variant) for k, v in group.items()})
        print(name, len(group))
    if max(len(v["target"]) for v in clips.values()) > 96:
        raise ValueError("Split long passages before synthesis")
