"""Strict corner-to-corner recurrent NCA. No pooling, attention or episodic lookup."""
from dataclasses import dataclass
import torch
from torch import nn

WORDS = "will bill maya tess luca noor red blue green gold likes".split()
COLOURS = WORDS[6:10]


@dataclass(frozen=True)
class Config:
    width: int = 13
    rules: int = 3
    dual: bool = True
    transport: str = "residual"
    side: int = 4
    signal: int = 8
    slow_rate: float = .5
    split_sources: bool = False

    def __post_init__(self):
        if self.side < 2 or self.width < 1 or self.rules < 1:
            raise ValueError("Invalid dimensions")
        if self.transport not in ("residual", "fixed", "none"):
            raise ValueError("Unexpected signal transport")
        if not 0 < self.slow_rate < 1:
            raise ValueError("Expected a slow rate in (0,1)")


def edges(n):
    # Only yesterday's north and west cells can send to a cell.
    a = torch.zeros(n*n, n*n)
    for i in range(n*n):
        if i >= n:
            a[i, i-n] = 1
        if i % n:
            a[i, i-1] = 1
    return a / a.sum(1,keepdim=True).clamp_min(1)


class Rule(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.c, self.k = cfg.width, cfg.rules
        inputs = self.c*(2+int(cfg.dual)) + cfg.signal
        self.update = nn.Linear(inputs, self.c*(self.k+1) + (self.k if self.k>1 else 0))

    def forward(self, h, incoming, message, other, rate, uniform):
        sources = [h, incoming, message]
        if other is not None:
            sources.append(other)
        z = self.update(torch.cat(sources, -1))
        c, k = self.c, self.k
        if k == 1:
            p = torch.ones_like(z[..., :1])
            v = z[..., c:].tanh()
        else:
            p = z[..., c:c+k].softmax(-1)
            if uniform:
                p = torch.full_like(p, 1/k)
            v = (z[..., c+k:].unflatten(-1,(k,c)).tanh()*p.unsqueeze(-1)).sum(-2)
        return h + rate*z[..., :c].sigmoid()*(v-h), p


class Corner(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        n = cfg.side
        self.register_buffer("links", edges(n), persistent=False)
        source = torch.zeros(n*n, 1)
        source[0] = 1
        self.register_buffer("source", source, persistent=False)
        self.register_buffer("east", source.roll(n-1,0), persistent=False)
        self.register_buffer("south", source.roll(n*(n-1),0), persistent=False)
        self.embedding = nn.Embedding(len(WORDS), cfg.signal)
        if cfg.transport == "residual":
            self.send = nn.Linear(cfg.signal + cfg.width, cfg.signal, bias=False)
        self.fast = Rule(cfg)
        if cfg.dual:
            self.slow = Rule(cfg)
        self.readout = nn.Linear(cfg.width*(1+int(cfg.dual)),4)

    def initial(self, batch):
        z = self.embedding.weight.new_zeros
        h = z(batch,self.cfg.side**2,self.cfg.width)
        return h, torch.zeros_like(h) if self.cfg.dual else None, z(batch,self.cfg.side**2,self.cfg.signal)

    def read(self, state):
        h, m, _ = state
        far = h[:, -1] if m is None else torch.cat([h[:, -1], m[:, -1]], -1)
        return self.readout(far)

    def step(self, state, token=None, *, cut=False, no_signal=False, no_state_links=False,
             no_memory=False, uniform=False, links=None, source=None):
        h, m, sent = state
        a = self.links if links is None else links
        x = torch.zeros_like(sent) if token is None else self.embedding(token)[:, None] * (
            self.source if source is None else source)
        # Only a one-hop skip on cell edges. No instantaneous distant inputs.
        if not cut and not no_signal and self.cfg.transport != "none":
            x = x + a @ sent
        if self.cfg.transport == "residual":
            sent = x + .125*self.send(torch.cat([x, h], -1)).tanh()
        else:
            sent = x
        neighbours = lambda s: torch.zeros_like(s) if cut or no_state_links else a @ s
        f, g = self.fast(h, neighbours(h), x, m, 1., uniform)
        if m is not None:
            m, _ = self.slow(m, neighbours(m), x, f, self.cfg.slow_rate, uniform)
            if no_memory:
                m = torch.zeros_like(m)
        return (f,m,sent),g

    def forward(self, tokens, *, gap=0, blanks=7, interrupt=None, **opts):
        state = self.initial(len(tokens))
        stream = list(tokens.unbind(1))
        for t, ids in enumerate(stream[:6] + [None]*gap):
            # Optional spatial control: the two facts cannot meet until
            # the readout cell. The query still has six hops to travel.
            source = None
            if self.cfg.split_sources and t<6:
                source = self.east if t<3 else self.south
            state, _ = self.step(state, ids, source=source, **opts)
        if interrupt is not None:
            state = interrupt(state)
        for ids in stream[6:] + [None]*blanks:
            state, _ = self.step(state, ids, **opts)
        return self.read(state)


def cases(test, split="pilot"):
    rows, labels = [], []
    for a in range(6):
        for b in range(6):
            if a == b:
                continue
            for c in range(4):
                for d in range(4):
                    if split == "pilot":
                        hold = (a+b+c+d)%4 == 0
                    elif split == "names":
                        hold = (a//2 == b//2)
                    else:
                        raise ValueError(split)
                    if hold == test:
                        for q,y in ((a,c),(b,d)):
                            rows.append([a,10,c+6,b,10,d+6,q,10])
                            labels.append(y)
    return torch.tensor(rows),torch.tensor(labels)


def metrics(logits, x, y):
    prediction = logits.argmax(-1)
    ok = prediction == y
    mask = x[:,2] != x[:,5]
    pair = ok[mask].view(-1,2).all(1)
    swapped = x.clone()
    swapped[:,[2,5]] = x[:,[5,2]]
    order = {tuple(r):i for i,r in enumerate(x.tolist())}
    twin = torch.tensor([order[tuple(r)] for r in swapped.tolist()],device=x.device)
    four = (ok & ok[twin])[mask].view(-1,2).all(1)
    changed = prediction.view(-1,2)[mask[::2]].diff(dim=1).ne(0)
    p = logits.softmax(-1).view(-1,2,4)[mask[::2]]
    return dict(correct=int(ok.sum()), total=len(y), accuracy=float(ok.double().mean()),
                pair_count=len(pair), pairs=int(pair.sum()), paired=float(pair.double().mean()),
                all_four=float(four.double().mean()), changed=float(changed.double().mean()),
                query_tv=float((p[:,0]-p[:,1]).abs().sum(-1).mean()/2),
                first=float(ok[::2].double().mean()), second=float(ok[1::2].double().mean()))
