import torch
from transformers.modeling_outputs import BaseModelOutputWithPast


class Decoder:
    def __init__(self, model, capacity):
        self.model = model
        self.original = model.forward
        self.capacity = capacity
        model.forward = self.forward
        self.graph = None
        self.ready = False

    def update(self, k, v, index, kwargs):
        dst_k, dst_v = self.cache[index]
        dst_k.index_copy_(2, self.pos, k)
        dst_v.index_copy_(2, self.pos, v)
        return dst_k, dst_v

    def step(self):
        h = self.x
        rope = self.model.rotary_emb(h, self.ids)
        for layer in self.model.layers:
            h = layer(
                h,
                attention_mask=self.mask,
                position_ids=self.ids[0],
                past_key_values=self,
                use_cache=True,
                cache_position=self.pos,
                position_embeddings=rope,
            )[0]
        return self.model.norm(h)

    def capture(self, x, cache):
        self.x = torch.zeros_like(x[:, :1].contiguous())
        self.pos = torch.zeros(1, dtype=torch.long, device=x.device)
        self.ids = torch.zeros((3, x.size(0), 1), dtype=torch.long, device=x.device)
        self.mask = torch.zeros((x.size(0), 1, 1, self.capacity), dtype=torch.bool, device=x.device)
        self.cache = []
        for layer in cache.layers:
            k = layer.keys
            self.cache.append(tuple(x.new_zeros((*k.shape[:2], self.capacity, k.size(-1))) for _ in range(2)))
        stream = torch.cuda.Stream()
        stream.wait_stream(torch.cuda.current_stream())
        with torch.cuda.stream(stream):
            for _ in range(3):
                self.step()
        stream.synchronize()
        self.graph = torch.cuda.CUDAGraph()
        with torch.cuda.graph(self.graph, stream=stream):
            self.h = self.step()

    def forward(self, *args, **kw):
        x = kw["inputs_embeds"]
        mask = kw["attention_mask"]
        if x.size(1) > 1:
            result = self.original(*args, **kw)
            if self.graph is None:
                self.capture(x, result.past_key_values)
            n = x.size(1)
            if n >= self.capacity or self.x.size(0) != x.size(0):
                raise ValueError(x.shape)
            for (k, v), layer in zip(self.cache, result.past_key_values.layers, strict=True):
                k[:, :, :n].copy_(layer.keys)
                v[:, :, :n].copy_(layer.values)
            self.mask.zero_()
            self.mask[:, :, 0, :n].copy_(mask[:, None, :])
            return result
        n = mask.size(1)
        if n > self.capacity:
            raise ValueError(n)
        self.mask[:, :, :, n - 1].fill_(True)
        self.pos.copy_(kw["cache_position"])
        self.x.copy_(x)
        self.ids.copy_(kw["position_ids"])
        self.graph.replay()
        h = self.h.clone()
        if not self.ready:
            ref = self.original(*args, **kw).last_hidden_state
            err = (h - ref).abs()
            print("decoder check", x.shape, err.max().item(), err.mean().item(), flush=True)
            print(
                "cos",
                torch.nn.functional.cosine_similarity(ref.float(), h.float(), dim=-1).min().item(),
                flush=True,
            )
            if not torch.equal(h, self.step()):
                raise ValueError("capture mismatch")
            if not torch.nn.functional.cosine_similarity(ref.float(), h.float(), dim=-1).min() > 0.999:
                raise ValueError("decoder mismatch")
            self.ready = True
        return BaseModelOutputWithPast(
            last_hidden_state=h, hidden_states=(h,), past_key_values=kw["past_key_values"]
        )
