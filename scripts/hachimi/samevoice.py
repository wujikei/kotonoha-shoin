import argparse
import collections
import json
import os
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from safetensors import safe_open
from torch.nn.functional import normalize

os.environ["HF_HUB_OFFLINE"] = "1"
from qwen_tts.core.models.modeling_qwen3_tts import (
    Qwen3TTSConfig,
    Qwen3TTSSpeakerEncoder,
    mel_spectrogram,
)


def load(device):
    folder = Path("Qwen3-TTS-12Hz-1.7B-Base")
    config = Qwen3TTSConfig.from_json_file(folder / "config.json")
    encoder = Qwen3TTSSpeakerEncoder(config.speaker_encoder_config)
    prefix = "speaker_encoder."
    with safe_open(str(folder / "model.safetensors"), framework="pt") as f:
        encoder.load_state_dict({k[len(prefix) :]: f.get_tensor(k) for k in f.keys() if k.startswith(prefix)})
    return encoder.eval().to(device)


def features(encoder, files):
    rows = []
    for f in files:
        y, hz = sf.read(f, dtype="float32")
        assert hz == 24000 and y.ndim == 1, f
        rows.append(y)
    y = torch.from_numpy(np.stack(rows)).to(next(encoder.parameters()).device)
    mel = mel_spectrogram(y.clamp(-1, 1), 1024, 128, 24000, 256, 1024, 0, 12000).transpose(1, 2)
    return normalize(encoder(mel))


def compare(encoder, refs, directory, limit, batch):
    dest = Path("ears", directory, "voice.jsonl")
    dest.parent.mkdir(exist_ok=True, parents=True)
    have = {json.loads(r)[0] for r in dest.read_text("utf8").splitlines()} if dest.is_file() else set()
    groups = collections.defaultdict(list)
    for f in Path(directory).glob("*.wav"):
        if f.stem not in have:
            groups[sf.info(f).frames].append(f)
    print(directory, sum(map(len, groups.values())), "remaining", flush=True)
    start = time.monotonic()
    scores = []
    with dest.open("a", encoding="utf8", newline="\n") as out:
        for n, files in sorted(groups.items()):
            b = max(1, min(batch, 960000 // n))
            for i in range(0, len(files), b):
                group = files[i : i + b]
                value = (features(encoder, group) @ refs.T).cpu().numpy()
                for f, s in zip(group, value):
                    row = [f.stem, *[round(float(x), 5) for x in s]]
                    print(json.dumps(row), file=out)
                    scores.append(s)
                if limit and len(scores) >= limit:
                    break
                if len(scores) % 1000 < b:
                    print(len(scores), round(time.monotonic() - start, 1), flush=True)
                    out.flush()
            if limit and len(scores) >= limit:
                break
    if scores:
        print(directory, len(scores), np.percentile(scores, [2, 50, 98], axis=0).round(2), flush=True)


@torch.inference_mode()
def review(folders, cpu=False, limit=0, batch=24):
    torch.set_num_threads(3)
    encoder = load("cpu" if cpu else "cuda")
    refs = torch.cat(
        [
            features(encoder, [f + ".wav"])
            for f in [
                "HachiMic/presets/基米-miao",
                "HachiMic/examples/references/平稳讲解",
                "opener/19",
                "opener/20",
            ]
        ]
    )
    print("reference matrix", np.round((refs @ refs.T).cpu().numpy(), 2), flush=True)
    for directory in folders:
        compare(encoder, refs, directory, limit, batch)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folders", nargs="+")
    p.add_argument("--limit", type=int, default=0)
    p.add_argument("--batch", type=int, default=24)
    p.add_argument("--cpu", action="store_true")
    review(**vars(p.parse_args()))
