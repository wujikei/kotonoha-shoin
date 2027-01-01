"""Assemble the chosen takes, keeping CTC alignments on the final PCM clock."""

import argparse
import hashlib
import io
import json
import os
import wave
from pathlib import Path

import numpy as np
import soundfile as sf
from judge import match, targets, units
from planning import only, read

RATE = 24000
MS = RATE // 1000


def encode(y):
    if not np.isfinite(y).all() or not 0.01 < np.abs(y).max() < 1:
        raise ValueError("silent, invalid or clipped")
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as f:
        f.setparams((1, 2, RATE, 0, "NONE", ""))
        f.writeframes(np.round(y * 32767).astype("<i2").tobytes())
    return buffer.getvalue()


def prepare_clip(path, basic=False):
    signal, rate = sf.read(path, dtype="float32")
    if rate != RATE or signal.ndim != 1:
        raise ValueError(path)
    size = MS * 5
    power = (signal[: len(signal) // size * size].reshape(-1, size) ** 2).mean(-1)
    energy = np.sqrt(power)
    main = energy > max(0.00075, energy.max() * 0.025)
    active = np.flatnonzero(energy > max(0.0003, energy.max() * 0.008))
    if not main.any() or not active.size:
        raise ValueError(path)
    avg = np.sqrt((energy[main] ** 2).mean())
    head, tail = (60, 110) if basic else (78, 115)
    lo = int(active[0]) * size - head * MS
    hi = int(active[-1] + 1) * size + tail * MS
    y = np.pad(signal[max(0, lo) : hi], (max(-lo, 0), max(0, hi - len(signal))))
    y *= min(0.101 / avg, 0.93 / np.abs(y).max())
    y[:96] *= np.linspace(0, 1, 96)
    y[-96:] *= np.linspace(1, 0, 96)
    return y, lo // MS


def marks(path, target, y, offset):
    kana, phones = targets(target)
    with np.load(Path("ears", path.with_suffix(".npz"))) as logits:
        ka = match(logits["k"], kana, 1.25, True)[3]
        ph = match(logits["p"], phones, 1.55, True)[3]
    if not ka or not ph or min(ka + ph) < 0:
        raise ValueError(("Unaligned", path))
    # Each CTC step covers 20 ms; the listener added 150 ms before the original waveform.
    energy = np.sqrt((y.reshape(-1, MS) ** 2).mean(1))
    rms = np.convolve(energy, np.ones(7) / 7, mode="same")
    j = 0
    i = 0
    events = []
    for syllable, consonant, *_ in units(target):
        a, b = ka[i], ph[j]
        center = a if abs(a - b) > 3 else min(a, b)
        estimated = center * 20 + 12.5 - 150 - offset
        events.append((i, estimated))
        j += 1 + bool(consonant)
        i += len(syllable)
    times = [0] * len(target)
    for n, (i, event) in enumerate(events):
        ref = round(event - 30)
        low = times[i - 1] + 23 if i else 0
        high = len(rms) - (len(events) - n) * 23
        if high < low:
            raise ValueError(("Insufficient audio", path))
        ref = max(low, min(ref, high))
        if n:
            previous = events[n - 1][1]
            lo = min(ref, max(low, round(previous + (event - previous) * 0.42), ref - 36))
            hi = min(ref + 20, high)
            region = np.arange(lo, hi + 1)
            cost = np.minimum(1, rms[region] / 0.085) + 0.36 * ((region - ref) / 30) ** 2
            ref = int(region[cost.argmin()])
        else:
            ref = max(0, min(ref, int(np.argmax(energy > 0.001))) - 35)
        end = events[n + 1][0] if n + 1 < len(events) else len(target)
        times[i:end] = [ref] * (end - i)
    return times


def timed_units(sequence, times):
    result = []
    i = 0
    for token in sequence:
        n = len(only(token))
        result.append(times[i] if n else -1)
        i += n
    if i != len(times):
        raise ValueError((sequence, i, len(times)))
    return result


def save_json(file, data):
    raw = (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
    tmp = file.with_suffix(".tmp")
    tmp.write_bytes(raw)
    os.replace(tmp, file)


def compile_takes(plan, origin, output, cues, chosen, approved, basic):
    rows = read("targets")
    joins = read("joins")
    rendered = output / "rendered"
    rendered.mkdir(parents=True, exist_ok=True)
    align = {label for sections in cues.values() for label, _ in sections}
    timed = {origin[label]["id"] for label in align}
    built = {}
    jobs = {}
    pending = []
    total = 0
    for label, item in plan.items():
        k = origin[label]["id"]
        if k not in built:
            names = joins.get(k, [k])
            expected = only(item["reading"]).replace("を", "お")
            if expected != "".join(rows[n]["target"] for n in names):
                raise ValueError((label, "changed reading"))
            if any(n not in approved and n not in basic and n not in chosen for n in names):
                pending.append(label)
                continue
            pieces = []
            times = []
            elapsed = 0
            for n in names:
                loc = basic.get(n) or approved.get(n)
                path = Path(loc) if loc else Path(chosen[n][1], n + ".wav")
                y, start = prepare_clip(path, n in basic)
                if k in timed:
                    times.extend(elapsed + t for t in marks(path, rows[n]["target"], y, start))
                pieces.append(y)
                elapsed += len(y) // MS
                if n != names[-1]:
                    pause = 162 if rows[n]["reading"].strip().endswith(("。", "！", "？")) else 48
                    pieces.append(np.zeros(pause * MS, dtype=np.float32))
                    elapsed += pause
            raw = encode(np.concatenate(pieces))
            stem = hashlib.sha256(raw).hexdigest()[:14]
            file = rendered / (stem + ".wav")
            if not file.exists():
                tmp = file.with_suffix(".tmp")
                tmp.write_bytes(raw)
                os.replace(tmp, file)
            elif file.read_bytes() != raw:
                raise ValueError(("stale or conflicting recording", stem))
            built[k] = stem, times
            total += len(raw)
            if len(built) % 2000 == 0:
                print("rendered", len(built), total, flush=True)
        jobs[label] = dict(item, id=built[k][0])
    print(f"{len(jobs)}/{len(plan)} labels, {len(built)} readings, {total:,} bytes, {len(pending)} missing")
    results = {}
    for subject, seq in cues.items():
        results[subject] = out = {}
        for label, units_ in seq:
            if label in jobs:
                times = built[origin[label]["id"]][1]
                out[label] = timed_units(units_, times)
        print(subject, len(out), "/", len(seq))
    if pending:
        print("still missing", pending[:4])
        return False
    save_json(output / "jobs.json", jobs)
    for subject, data in results.items():
        save_json(output / (subject + "Cues.json"), data)
    return True


def optional(name):
    return read(name) if Path(name + ".json").is_file() else {}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--origin", type=Path)
    args = parser.parse_args()
    plan = json.loads((args.work / "plan.json").read_bytes())
    cues = json.loads((args.work / "cues.json").read_bytes())
    source = json.loads(args.origin.read_bytes()) if args.origin else plan
    ok = compile_takes(
        plan, source, args.work, cues, read("chosen"), optional("approved"), optional("approved-kana")
    )
    raise SystemExit(0 if ok else 1)
