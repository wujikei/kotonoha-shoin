import argparse
import hashlib
import json
import os
import re
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from batch_graph import load, prompt


def batches(rows, n):
    for i in range(0, len(rows), n):
        yield rows[i : i + n]


def stable_id(text):
    return int(hashlib.sha256(text.encode()).hexdigest()[:8], 16)


def run(args):
    out = Path(args.output)
    out.mkdir(parents=True, exist_ok=True)
    records = json.loads(Path(args.input).read_bytes())
    by_len = lambda v: (len(v[1]) // 3, stable_id(v[0]))
    rows = sorted([(k, v) for k, v in records.items() if not (out / (k + ".wav")).exists()], key=by_len)
    if args.limit:
        rows = rows[: args.limit]
    print("remaining", len(rows), flush=True)
    if not rows:
        return
    os.environ["VOICE_CAPACITY"] = str(args.capacity)
    sdk = load(args.size)
    pr = prompt(sdk, args.ref)
    if args.speaker:
        pr[0].ref_spk_embedding = prompt(sdk, args.speaker)[0].ref_spk_embedding
    decoder = sdk.model.speech_tokenizer
    decode = decoder.decode

    def parts(codes):
        waves = []
        for chunk in batches(codes, args.decode):
            audio, rate = decode(chunk)
            waves.extend(audio)
        return waves, rate

    decoder.decode = parts
    started = time.monotonic()
    total = 0
    seconds = 0
    for batch in batches(rows, args.batch):
        t = time.monotonic()
        manual_seed = stable_id(args.output + batch[0][0] + str(args.seed))
        torch.manual_seed(manual_seed)
        texts = [v for _, v in batch]
        texts = (texts * args.batch)[: args.batch]
        limit = max(28, int(max(map(len, texts)) * 3.6 + 15))
        if args.size == "1.7B" and args.batch >= 6 or torch.cuda.memory_reserved() > 5.25 * 2**30:
            torch.cuda.empty_cache()
        audio, rate = sdk.generate_voice_clone(
            text=texts,
            language=["Japanese"] * len(texts),
            voice_clone_prompt=pr,
            max_new_tokens=limit,
            non_streaming_mode=args.offline,
            temperature=args.temp,
        )
        assert rate == 24000
        for (stem, line), wave in zip(batch, audio):
            assert re.fullmatch(r"[-\w]+", stem) and np.isfinite(wave).all(), stem
            path = out / (stem + ".wav")
            part = path.with_suffix(".tmp")
            sf.write(part, wave, rate, format="WAV", subtype="FLOAT")
            os.replace(part, path)
            seconds += len(wave) / rate
        total += len(batch)
        now = time.monotonic()
        if total == len(rows) or total % 100 < args.batch or total <= 3 * args.batch:
            print(
                f"{total}/{len(rows)} {now - t:.2f} s, {total / (now - started):.1f}/s {round(seconds)}s audio, {torch.cuda.memory_reserved() / 2**30:.2f}G, ETA {int((len(rows) - total) * (now - started) / total)}s",
                flush=True,
            )
        if (out / "pause").exists():
            break


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--size", default="0.6B")
    p.add_argument("--batch", type=int, default=10)
    p.add_argument("--capacity", type=int, default=176)
    p.add_argument("--decode", type=int, default=4)
    p.add_argument("--limit", type=int, default=0)
    p.add_argument("--seed", type=int, default=13)
    p.add_argument("--offline", action="store_true")
    p.add_argument("--ref", default="HachiMic/presets/基米-miao")
    p.add_argument("--speaker")
    p.add_argument("--temp", type=float, default=0.9)
    run(p.parse_args())
