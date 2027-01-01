"""Local, recurrent neural grids. No history buffers, attention or retrieval."""
from dataclasses import dataclass
import torch
from torch import nn
from torch.nn import functional as F


@dataclass(frozen=True)
class Config:
    vocab: int
    outputs: int = 4
    size: int = 4
    width: int = 12
    rules: int = 3
    dual: bool = True
    steps: int = 1
    neighbours: int = 4
    coarse: bool = False
    rate: float = 0.5
    independent: bool = False
    corner: bool = False
    blanks: int = 0

    def __post_init__(self):
        if self.size not in (4, 8, 16, 32) or self.rules not in (1, 3, 4, 8):
            raise ValueError("Unsupported grid or rule count")
        if self.neighbours not in (4, 8, 24) or self.steps < 1 or self.width < 1:
            raise ValueError("Invalid neighbourhood, steps or width")
        if self.coarse and not self.dual:
            raise ValueError("Hierarchical pooling requires a slow grid")
        if self.independent and self.coarse:
            raise ValueError("Pooling connects cells in independent mode")
        if self.blanks < 0:
            raise ValueError("Blank tick count must be nonnegative")
        if not 0 < self.rate < 1:
            raise ValueError("Slow rate must lie between zero and one")


def pool2(x, size):
    b, _, c = x.shape
    return x.reshape(b, size//2, 2, size//2, 2, c).mean((2, 4)).reshape(b, -1, c)


def expand2(x, size):
    b, _, c = x.shape
    return (x.reshape(b, size//2, 1, size//2, 1, c)
            .expand(-1, -1, 2, -1, 2, -1).reshape(b, size*size, c))


class Field(nn.Module):
    def __init__(self, cfg, size, inputs):
        super().__init__()
        k, c = cfg.rules, cfg.width
        self.k, self.c, self.size, self.neighbours = k, c, size, cfg.neighbours
        self.independent = cfg.independent
        self.net = nn.Linear(inputs*c, (k+1)*c + (k if k > 1 else 0))
        # Small stencils as constant matrices avoid repeated indexing kernels.
        # Large grids use pooling/shifts, with the same zero boundary.
        if size <= 8:
            axis = torch.arange(size*size)
            y, x = axis//size, axis%size
            dx, dy = (x[:, None]-x).abs(), (y[:, None]-y).abs()
            dist = dx+dy if cfg.neighbours == 4 else torch.maximum(dx, dy)
            mask = (dist > 0) & (dist <= (2 if cfg.neighbours == 24 else 1))
            self.register_buffer("adj", mask.float()/cfg.neighbours, persistent=False)
        else:
            self.adj = None

    def local(self, s):
        if self.adj is not None:
            return self.adj @ s
        n, d = self.size, self.neighbours
        x = s.transpose(1, 2).reshape(len(s), self.c, n, n)
        if d == 4:
            p = F.pad(x, (1, 1, 1, 1))
            y = (p[:, :, 2:, 1:-1]+p[:, :, :-2, 1:-1]+p[:, :, 1:-1, 2:]+p[:, :, 1:-1, :-2])/4
        else:
            r = 1 if d == 8 else 2
            y = (F.avg_pool2d(x, 2*r+1, 1, r, divisor_override=1) - x)/d
        return y.flatten(2).transpose(1, 2)

    def forward(self, old, inputs, rate=1., cut=False, uniform=False):
        local = torch.zeros_like(old) if cut or self.independent else self.local(old)
        z = self.net(torch.cat((old, local, *inputs), -1))
        gate = z[..., :self.c].sigmoid()
        if self.k == 1:
            proposal, mix = z[..., self.c:].tanh(), torch.ones_like(z[..., :1])
        else:
            mix = z[..., self.c:self.c+self.k].softmax(-1)
            if uniform:
                mix = torch.full_like(mix, 1/self.k)
            proposals = z[..., self.c+self.k:].unflatten(-1, (self.k, self.c)).tanh()
            proposal = (mix.unsqueeze(-1)*proposals).sum(-2)
        return old + (rate*gate)*(proposal-old), mix


class NCA(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        n, c = cfg.size, cfg.width
        self.embed = nn.Embedding(cfg.vocab, c)
        self.spatial = nn.Parameter(1 + .35*torch.randn(n*n, c))
        if cfg.corner:
            origin = torch.zeros(n*n, 1)
            origin[0] = 1.
            self.register_buffer("origin", origin, persistent=False)
        self.fast = Field(cfg, n, 4 if cfg.dual else 3)
        if cfg.dual:
            self.slow = Field(cfg, n//2 if cfg.coarse else n, 4)
            self.rest = nn.Parameter(torch.zeros(c))
        self.readout = nn.Linear((2 if cfg.dual else 1)*c, cfg.outputs)

    def initial(self, batch):
        cfg = self.cfg
        fast = self.spatial.new_zeros(batch, cfg.size**2, cfg.width)
        slow = None
        if cfg.dual:
            slow = self.spatial.new_zeros(batch, self.slow.size**2, cfg.width)
        return fast, slow

    def read(self, state):
        fast, slow = state
        features = fast[:, -1] if self.cfg.corner else fast.mean(1)
        if slow is not None:
            features = torch.cat((features, slow[:, -1] if self.cfg.corner else slow.mean(1)), -1)
        return self.readout(features)

    def step(self, ids, state, *, cut=False, uniform=False, no_memory=False):
        fast, slow = state
        cfg = self.cfg
        pulse = torch.zeros_like(fast) if ids is None else self.embed(ids)[:, None, :] * self.spatial
        if cfg.corner:
            pulse = pulse*self.origin
        inputs = [pulse]
        if cfg.dual:
            inputs.append(expand2(slow, cfg.size) if cfg.coarse else slow)
        for _ in range(cfg.steps):
            fast, gates = self.fast(fast, inputs, cut=cut, uniform=uniform)
        slow_gates = None
        if cfg.dual:
            write = [fast, pulse]
            if cfg.coarse:
                write = [pool2(x, cfg.size) for x in write]
            slow, slow_gates = self.slow(slow, write, cfg.rate, cut, uniform)
            if no_memory:
                slow = torch.zeros_like(slow)
        return (fast, slow), (gates, slow_gates)

    def sleep(self, state, cycles=1):
        fast, slow = state
        if slow is None:
            raise ValueError("Sleep requires a slow grid")
        for _ in range(cycles):
            # Neither the token history nor the fast grid is available for repair.
            slow, _ = self.slow(slow, [torch.zeros_like(slow), self.rest.expand_as(slow)], self.cfg.rate)
        return fast, slow

    def forward(self, tokens, *, state=None, sequence=False, intervene=None, **opts):
        if sequence and self.cfg.blanks:
            raise ValueError("Post-query blanks only apply to final classification")
        state = self.initial(len(tokens)) if state is None else state
        logits = []
        for i, ids in enumerate(tokens.unbind(1)):
            if intervene and i == intervene[0]:
                state = intervene[1](state)
            state, _ = self.step(ids, state, **opts)
            if sequence:
                logits.append(self.read(state))
        for _ in range(self.cfg.blanks):
            state, _ = self.step(None, state, **opts)
        return torch.stack(logits, dim=1) if sequence else self.read(state)
