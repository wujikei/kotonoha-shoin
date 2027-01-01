import re

from planning import end, only


def cut(text):
    return [s for s in re.split(r"(?<=[。、！？!?,，…）―])", text) if s.strip("」「『』＊…― ")]


def prepare(r):
    spelling, endings = cut(r["reading"]), cut(r["speak"])
    if len(spelling) != len(endings) or len(r["target"]) <= 28:
        endings = [r["speak"]] if len(r["target"]) <= 28 else list(spelling)
    if len(r["target"]) <= 28:
        return [r]
    parts = []
    t = 0
    for i, unit in enumerate(spelling):
        n = len(only(unit))
        if n == 0:
            continue
        parts.append({"reading": unit, "target": r["target"][t : t + n], "speak": endings[i]})
        t += n
    assert t == len(r["target"])
    # Keep short quotes with the clause they belong to.
    for i in range(len(parts) - 1, 0, -1):
        a, b = parts[i - 1 : i + 1]
        if (
            len(a["target"]) + len(b["target"]) <= 28
            and not a["reading"].endswith("。")
            or min(len(a["target"]), len(b["target"])) < 6
        ):
            parts[i - 1 : i + 1] = [{k: a[k] + b[k] for k in a}]
    return [dict(r, **part) for part in parts]


def sounds(v, mode):
    text = v["speak"]
    if mode != "print":

        def pronounce(c, phones):
            return next(phones) if only(c) else c

        phones = iter(v["target"])
        text = "".join(pronounce(c, phones) for c in v["reading"])
    text = re.sub(r"[「」『』＊\s]", "", text.strip("―… 　。、"))
    if mode == "kata":
        text = "".join(chr(ord(c) + 96) if "ぁ" <= c <= "ゖ" else c for c in text)
    return end(text)
