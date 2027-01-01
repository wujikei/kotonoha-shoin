import argparse
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from scipy.signal import resample_poly

os.environ["HF_HUB_OFFLINE"] = "1"
sys.path.insert(0, str(next(Path("hira-tool").glob("*hiragana-asr*")).resolve()))
from src.asr.model import DualCTCModel, KanaVocab, PhonemeVocab
from transformers import Wav2Vec2Config, Wav2Vec2Model


class Listener:
    def __init__(self, device):
        self.kana = KanaVocab()
        self.phones = PhonemeVocab()
        self.device = device
        torch.set_num_threads(4)
        config = Wav2Vec2Config.from_json_file("asr-config.json")
        data = torch.load("kana.pt", map_location="cpu", weights_only=True, mmap=True)
        print("Kana CTC", data.get("pretrained"), data.get("inter_ctc_layer"), device, flush=True)
        model = DualCTCModel(
            Wav2Vec2Model(config),
            self.kana.size,
            self.phones.size,
            config.hidden_size,
            data.get("inter_ctc_layer") or config.num_hidden_layers // 2,
        )
        missing = model.load_state_dict(data.get("model_state_dict", data), strict=False)
        if missing.missing_keys or set(missing.unexpected_keys) - {"encoder.masked_spec_embed"}:
            raise RuntimeError(str(missing)[:350])
        self.model = model.eval().to(device)
        self.padding = 2400

    @torch.inference_mode()
    def logits(self, waves):
        lengths = torch.tensor([len(w) + 2 * self.padding for w in waves], dtype=torch.long)
        width = int(lengths.max())
        audio = torch.zeros((len(waves), width), dtype=torch.float32)
        mask = torch.arange(width).unsqueeze(0) < lengths.unsqueeze(1)
        for i, w in enumerate(waves):
            padded = np.pad(w, self.padding)
            audio[i, : len(padded)] = torch.from_numpy(
                (padded - padded.mean()) / np.sqrt(padded.var() + 1e-7)
            )
        with torch.autocast("cuda", dtype=torch.bfloat16, enabled=self.device == "cuda"):
            r = self.model(audio.to(self.device), mask.long().to(self.device))
        ks = r["kana_logits"].float().log_softmax(dim=-1).cpu().numpy()
        ps = r["phoneme_logits"].float().log_softmax(dim=-1).cpu().numpy()
        for n, w, k, p in zip(self.model.get_feat_extract_output_lengths(lengths).tolist(), waves, ks, ps):
            yield k[:n], p[:n]


def audio(path):
    w, s = sf.read(path, dtype="float32")
    if w.ndim == 2:
        w = w.mean(1)
    if s != 16000:
        w = resample_poly(w, 16000, s)
    return w


def levels(w):
    frames = w[: len(w) // 160 * 160].reshape(-1, 160)
    energy = np.sqrt((frames * frames).mean(1))
    gate = max(0.0009, energy.max() * 0.032)
    active = np.flatnonzero(energy > gate)
    if not len(active):
        return [0] * 5
    return [
        len(w) // 16,
        int(active[0]) * 10,
        int(active[-1] + 1) * 10,
        round(float(np.abs(w).max()), 4),
        round(float(np.sqrt(np.mean(energy[active] ** 2))), 4),
    ]


def transcribe(listener, folder, limit, batch_size, speed=100, dictionary=None):
    out = Path("ears" if speed == 100 else "speed" + str(speed)) / folder.name
    out.mkdir(parents=True, exist_ok=True)
    if dictionary is not None:
        from judge import metrics

    index = out / ("checks.jsonl" if dictionary is not None else "reads.jsonl")
    have = {json.loads(s)[0] for s in index.read_text("utf8").splitlines()} if index.exists() else set()
    files = sorted(
        (
            p
            for p in folder.glob("*.wav")
            if p.stem not in have and (dictionary is None or p.stem in dictionary)
        ),
        key=lambda p: p.stat().st_size,
    )
    if limit:
        files = files[:limit]
    print(folder, "to listen", len(files), flush=True)
    start = time.monotonic()
    with index.open("a", encoding="utf8", newline="\n") as log:
        i = 0
        while i < len(files):
            size = min(batch_size, max(1, int(23 / max(0.25, sf.info(files[i]).duration))))
            paths = files[i : i + size]
            waves = [audio(f) for f in paths]
            if speed != 100:
                waves = [resample_poly(w, 100, speed) for w in waves]
            for (k, p), f, w in zip(listener.logits(waves), paths, waves, strict=True):
                kana = listener.kana.decode(k.argmax(-1).tolist())
                phones = listener.phones.decode(p.argmax(-1).tolist())
                result = [f.stem, kana, phones, levels(w)]
                if dictionary is None:
                    np.savez(out / (f.stem + ".npz"), k=k.astype(np.float16), p=p.astype(np.float16))
                else:
                    # Dictionary clips have no word-synced text; retain only the two alignment scores.
                    text = dictionary[f.stem]["target"]
                    result.extend((text, metrics({"k": k, "p": p}, text, result[3])))
                print(json.dumps(result, ensure_ascii=False), file=log)
            log.flush()
            i += len(paths)
            if i == len(files) or i % 500 < size or i <= size:
                print(folder, i, "/", len(files), round(time.monotonic() - start, 1), "sec", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folders", nargs="+", type=Path)
    parser.add_argument("--cpu", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--speed", type=int, default=100)
    parser.add_argument("--dictionary", type=Path)
    parser.add_argument("--speaker", action="store_true")
    args = parser.parse_args()
    dictionary = json.loads(args.dictionary.read_bytes()) if args.dictionary else None
    listener = Listener("cpu" if args.cpu else "cuda")
    for f in args.folders:
        transcribe(listener, f, args.limit, args.batch, args.speed, dictionary)
    if args.speaker:
        del listener
        if not args.cpu:
            torch.cuda.empty_cache()
        from samevoice import review

        review(args.folders, args.cpu, args.limit, args.batch)
