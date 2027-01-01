import os
import sys
from pathlib import Path
from types import SimpleNamespace

import soundfile as sf
import torch

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"
sys.path.insert(0, str(Path(os.environ.get("HACHIMIC", "HachiMic")).resolve()))
from qwen_tts import Qwen3TTSModel
from studio.cuda_predictor import _OPTIONS, _Replay
from transformers import logging

logging.set_verbosity_error()


def graph_predictor(sdk):
    p = sdk.model.talker.code_predictor
    original = p.generate
    graphs = {}

    def sample(**kwargs):
        x = kwargs.pop("inputs_embeds")
        if kwargs != _OPTIONS or x.shape[1] != 2:
            raise ValueError((kwargs, x.shape))
        batch = x.shape[0]
        if batch not in graphs:
            reference = original(inputs_embeds=x, **kwargs)
            graph = _Replay(torch, p, x)
            state = torch.cuda.get_rng_state()
            expected = original(inputs_embeds=x, **kwargs).sequences
            after = torch.cuda.get_rng_state()
            torch.cuda.set_rng_state(state)
            test = graph(x)
            ok = torch.equal(test, expected) and torch.equal(torch.cuda.get_rng_state(), after)
            print(
                "validated", ok, x.shape, "peak", int(torch.cuda.max_memory_allocated() / 2**20), flush=True
            )
            if not ok:
                raise RuntimeError("CUDA mismatch")
            graphs[batch] = graph
            return reference
        return SimpleNamespace(sequences=graphs[batch](x))

    p.generate = sample
    return graphs


def load(size="0.6B"):
    torch.set_num_threads(5)
    sdk = Qwen3TTSModel.from_pretrained(
        str(Path("Qwen3-TTS-12Hz-" + size + "-Base").resolve()),
        device_map="cuda",
        dtype=torch.bfloat16,
        attn_implementation="sdpa",
        local_files_only=True,
        use_safetensors=True,
    )
    graph_predictor(sdk)
    from replay import Decoder

    Decoder(sdk.model.talker.model, int(os.getenv("VOICE_CAPACITY", "256")))
    return sdk


def prompt(model, voice):
    f = Path(voice)
    return model.create_voice_clone_prompt(
        ref_audio=sf.read(f.with_suffix(".wav"), dtype="float32"),
        ref_text=f.with_suffix(".txt").read_text("utf-8-sig").strip(),
    )
