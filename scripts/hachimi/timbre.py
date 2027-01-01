"""Check voice continuity in addition to pronunciation in a batch of short takes."""

import json
from pathlib import Path

import numpy as np
import soundfile as sf

from choose import beats, entries

WINDOW = np.hanning(240).astype("float32")
CORRECTION = np.correlate(WINDOW, WINDOW, mode="full")[239:315]
WEIGHT = np.linspace(1, 0.84, len(CORRECTION) - 10)


def intonation(path):
    wave, rate = sf.read(path, dtype="float32")
    if rate != 24000 or wave.ndim != 1:
        raise ValueError(path)
    signal = wave[: len(wave) // 4 * 4].reshape(-1, 4).mean(axis=-1)
    if signal.size < len(WINDOW):
        return [0] * 6
    frames = np.lib.stride_tricks.sliding_window_view(signal, len(WINDOW))[::90]
    power = (frames**2).mean(axis=-1)
    voiced = frames[power > max(0.00002, power.max() * 0.025)]
    if not len(voiced):
        return [0] * 6
    frames = (voiced - voiced.mean(axis=1, keepdims=True)) * WINDOW
    spectrum = np.abs(np.fft.rfft(frames, n=512)) ** 2
    acf = np.fft.irfft(spectrum)[:, : len(CORRECTION)] / CORRECTION
    acf /= np.maximum(acf[:, :1], 1e-12)
    peaks = (acf > np.roll(acf, -1, axis=1)) & (acf >= np.roll(acf, 1, axis=1))
    # Prefer the shortest strong period to avoid counting subharmonics.
    strength = np.where(peaks[:, 10:], acf[:, 10:], 0) * WEIGHT
    period = np.argmax(strength, axis=1) + 10
    pitch = 6000 / period[strength.max(axis=1) > 0.54]
    if not len(pitch):
        return [0, 0, 0, 0, len(frames), 0]
    quantiles = np.quantile(pitch, [0.20, 0.50, 0.80]).round()
    return [int(x) for x in quantiles] + [len(pitch), len(frames), int((pitch < 185).sum())]


def penalty(text, identity, profile):
    count = beats(text)
    _, median, _, n, _, low = profile
    floor = 0.942 if count <= 2 else 0.952 if count <= 3 else 0.959 if count <= 6 else 0.965
    # A short unvoiced consonant or a single low syllable is not a speaker change.
    if n >= 7 and (median < 190 or (median < 255 and low > n * 0.23)):
        return 9.0
    if n >= 7 and (median < 240 or (median < 285 and (identity < 0.961 or low > n * 0.14))):
        return 3.2
    if identity < floor - 0.009 or (identity < floor and n >= 6 and median < 307):
        return 2.5
    if identity < floor or (n >= 8 and median < 261) or (n >= 12 and median > 560):
        return 0.77
    return 0.0


def profiles(name, keys):
    measured = {key: values for key, *values in entries(name, "pitch")}
    missing = set(keys) - measured.keys()
    if missing:
        dest = Path("ears", name, "pitch.jsonl")
        with dest.open("a", encoding="utf8", newline="\n") as out:
            for key in sorted(missing):
                values = intonation(Path(name, key + ".wav"))
                print(json.dumps([key, *values]), file=out)
                measured[key] = values
    return measured
