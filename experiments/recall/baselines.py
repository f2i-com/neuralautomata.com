"""Small causal language-model controls and CPU online inference diagnostics.

Web-scale speed is outside this experiment. Each timing covers one complete
stream, including cache allocation, Python calls and the next-token head.
State passes untouched across all visit symbols. The caller owns resets.
"""

from contextlib import nullcontext
from statistics import median
from time import perf_counter_ns
import weakref

import torch
from torch import nn
from torch.nn import functional as F
from torch.utils._python_dispatch import TorchDispatchMode


def count_params(model):
    return sum(p.numel() for p in model.parameters() if p.requires_grad)


def _rotate(x, cos, sin):
    # Adjacent coordinates form rotation planes, with no positional table limit.
    even, odd = x[..., 0::2], x[..., 1::2]
    return torch.stack((even * cos - odd * sin,
                        odd * cos + even * sin), dim=-1).flatten(-2)


class _CausalBlock(nn.Module):
    def __init__(self, width, heads, ff):
        super().__init__()
        self.heads = heads
        self.attn_norm = nn.RMSNorm(width, eps=1e-5)
        self.qkv = nn.Linear(width, 3 * width, bias=False)
        self.mix = nn.Linear(width, width, bias=False)
        self.ff_norm = nn.RMSNorm(width, eps=1e-5)
        self.ff = nn.Sequential(nn.Linear(width, ff, bias=False),
                                nn.GELU(), nn.Linear(ff, width, bias=False))

    def forward(self, x, cos, sin, cache=None, pos=0):
        b, t, w = x.shape
        z = self.qkv(self.attn_norm(x)).view(b, t, 3, self.heads, w // self.heads)
        q, k, v = z.permute(2, 0, 3, 1, 4).unbind(0)
        q, k = _rotate(q, cos, sin), _rotate(k, cos, sin)
        if cache is not None:
            cache[0, :, :, pos:pos + 1, :].copy_(k)
            cache[1, :, :, pos:pos + 1, :].copy_(v)
            k, v = cache[:, :, :, :pos + 1, :].unbind(0)
        # At an online step every cached key is legal. Applying a triangular
        # 1-by-T mask here would incorrectly permit only the first key.
        # Optional comparison: one first-layer head gets a relative
        # two-token bias. It still computes content-dependent attention.
        bias = None
        if getattr(self, 'offset', False):
            dist = torch.arange(pos, pos+t, device=x.device)[:, None] - torch.arange(pos+t, device=x.device)
            bias = q.new_zeros((self.heads, t, pos+t))
            bias[0] = (dist == 2).to(q.dtype)*6.
            bias.masked_fill_(dist < 0, -torch.inf)
        y = F.scaled_dot_product_attention(q, k, v, attn_mask=bias, is_causal=cache is None and bias is None)
        x = x + self.mix(y.transpose(1, 2).reshape(b, t, w))
        return x + self.ff(self.ff_norm(x))


class Transformer(nn.Module):
    """Pre-norm, causal self-attention with rotary positions. No dropout."""

    def __init__(self, vocab=32, width=20, layers=2, heads=2, ff=None):
        super().__init__()
        if heads <= 0 or width % (2 * heads) or layers < 1:
            raise ValueError('Choose positive layers and an even width per head')
        self.heads, self.dim = heads, width // heads
        self.embedding = nn.Embedding(vocab, width)
        self.blocks = nn.ModuleList(
            _CausalBlock(width, heads, 3 * width if ff is None else ff)
            for _ in range(layers))
        self.norm = nn.RMSNorm(width, eps=1e-5)
        self.head = nn.Linear(width, vocab, bias=False)
        exponents = torch.arange(0, self.dim, 2, dtype=torch.float32) / self.dim
        self.register_buffer('frequency', 10000.0 ** (-exponents), persistent=False)

    def _run(self, tokens, cache=None, pos=0):
        x = self.embedding(tokens)
        positions = torch.arange(pos, pos + tokens.size(1), device=x.device)
        angles = positions[:, None] * self.frequency
        dtype = torch.get_autocast_dtype(x.device.type) if torch.is_autocast_enabled(x.device.type) else x.dtype
        cos, sin = angles.cos().to(dtype), angles.sin().to(dtype)
        for i, layer in enumerate(self.blocks):
            x = layer(x, cos, sin, None if cache is None else cache[i], pos)
        return self.head(self.norm(x))

    def forward(self, tokens):
        return self._run(tokens)

    def _reserve(self, batch, capacity):
        w = self.embedding.weight
        dtype = torch.get_autocast_dtype(w.device.type) if torch.is_autocast_enabled(w.device.type) else w.dtype
        shape = (len(self.blocks), 2, batch, self.heads, capacity, self.dim)
        return w.new_empty(shape, dtype=dtype), 0

    @torch.no_grad()
    def step(self, token, state=None):
        """Consume one [B] token. The returned cache is mutable and single-stream."""
        cache, pos = self._reserve(token.size(0), 1) if state is None else state
        if pos == cache.size(-2):
            larger, _ = self._reserve(token.size(0), 2 * pos)
            larger[..., :pos, :].copy_(cache)
            cache = larger
        logits = self._run(token[:, None], cache, pos)
        return logits[:, 0, :], (cache, pos + 1)


class GRU(nn.Module):
    """Single unidirectional recurrent layer with a normalized readout."""

    def __init__(self, vocab=32, width=32, embed=39):
        super().__init__()
        self.embedding = nn.Embedding(vocab, embed if embed is not None else width)
        self.cell = nn.GRU(self.embedding.embedding_dim, width, batch_first=True)
        self.norm = nn.LayerNorm(width)
        self.head = nn.Linear(width, vocab)

    def forward(self, tokens):
        output, _ = self.cell(self.embedding(tokens))
        return self.head(self.norm(output))

    @torch.no_grad()
    def step(self, token, state=None):
        output, state = self.cell(self.embedding(token[:, None]), state)
        return self.head(self.norm(output[:, 0, :])), state


@torch.inference_mode()
def check_parity(model, tokens, *, rtol=1e-4, atol=1e-5):
    """Assert full causal logits match every online prefix. Return max absolute error."""
    if tokens.ndim != 2 or tokens.size(1) == 0:
        raise ValueError('Expected nonempty [batch, time] tokens')
    was_training = model.training
    model.eval()
    try:
        # cuDNN otherwise permits TF32 for a full GRU and can use a different
        # precision for one-step calls. Compare the same precision on both paths.
        cudnn = torch.backends.cudnn
        precision = (cudnn.flags(enabled=cudnn.enabled, allow_tf32=False)
                     if tokens.is_cuda else nullcontext())
        with precision:
            full = model(tokens)
            state, pieces = None, []
            for token in tokens.unbind(1):
                logits, state = model.step(token, state)
                pieces.append(logits)
        online = torch.stack(pieces, dim=1)
        torch.testing.assert_close(online, full, rtol=rtol, atol=atol)
        return (online - full).abs().max().item()
    finally:
        model.train(was_training)


def _storages(obj):
    if isinstance(obj, torch.Tensor):
        yield obj.untyped_storage()
    elif isinstance(obj, (tuple, list)):
        for item in obj:
            yield from _storages(item)
    elif isinstance(obj, dict):
        yield from _storages(tuple(obj.values()))


def _bytes(obj):
    # A view retains the complete backing storage. Count aliases only once.
    return sum({s.data_ptr(): s.nbytes() for s in _storages(obj)}.values())


class _LiveBytes(TorchDispatchMode):
    """Trace CPU tensor storages visible at ATen operator boundaries.

    The input stream, fixed model tensors and their views are excluded.
    Weak references observe frees without retaining results. Opaque kernel
    temporaries, Python objects, allocator slack and process RSS are excluded.
    """

    def __init__(self, exclude):
        super().__init__()
        self.exclude = {s.data_ptr() for s in _storages(exclude)}
        self.current = self.peak = 0
        self.live = {}

    def _release(self, ptr, nbytes):
        self.current -= nbytes
        del self.live[ptr]

    def __torch_dispatch__(self, func, types, args=(), kwargs=None):
        result = func(*args, **(kwargs or {}))
        for s in _storages(result):
            ptr, size = s.data_ptr(), s.nbytes()
            if not size or ptr in self.exclude or ptr in self.live:
                continue
            self.current += size
            self.peak = max(self.current, self.peak)
            self.live[ptr] = weakref.ref(
                s, lambda _, p=ptr, n=size: self._release(p, n))
        return result


@torch.inference_mode()
def profile(model, tokens, repeats=3):
    """Return serializable CPU costs for one [1,T] sequence, with no resets.

    Allocate a transformer's cache once per stream using only its known length.
    All models receive a single token per call. No logits are retained. The
    separate memory pass includes outputs, old/new states and visible activations.
    Timing uses a warmup and the median stream duration per token. Set the
    process thread count in the benchmark driver, consistently for all models.
    """
    if tokens.ndim != 2 or tokens.size(0) != 1 or not tokens.size(1) or repeats < 1:
        raise ValueError('Use [1,T] tokens and at least one repeat')
    params, buffers = tuple(model.parameters()), tuple(model.buffers())
    if any(x.device.type != 'cpu' for x in (tokens, *params, *buffers)):
        raise ValueError('profile requires a CPU model and CPU tokens')
    n = tokens.size(1)
    was_training = model.training
    model.eval()

    def stream():
        state = model._reserve(1, n) if isinstance(model, Transformer) else None
        for i in range(n):
            logits, state = model.step(tokens[:, i], state)
            del logits
        return state

    try:
        stream()
        times = []
        for _ in range(repeats):
            t0 = perf_counter_ns()
            stream()
            times.append(perf_counter_ns() - t0)
        ms = median(times) / (n * 1e6)
        with _LiveBytes((tokens, params, buffers)) as trace:
            final = stream()
        state_bytes = _bytes(final)
        if trace.peak < state_bytes:
            raise RuntimeError('Incomplete state allocation trace')
        return dict(tokens=n, repeats=repeats, median_ms_per_token=ms,
                    tokens_per_second=1000.0 / ms, state_bytes=state_bytes,
                    peak_bytes=trace.peak, parameter_bytes=_bytes(params),
                    buffer_bytes=_bytes(buffers))
    finally:
        model.train(was_training)
