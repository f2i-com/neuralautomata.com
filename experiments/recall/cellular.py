"""Shared causal local update and five-cell delay lines for persistent writes."""
import torch
from torch import nn
from torch.nn import functional as F

D, S, ROWS, VOCAB = 48, 16, 5, 32


class Cellular(nn.Module):
    def __init__(self, paired=True):
        super().__init__()
        self.emb = nn.Embedding(VOCAB, D)
        self.cell = nn.Linear(2*D, D)
        self.route = nn.Linear(D, 2*S+1)
        self.head = nn.Linear(D, VOCAB)
        with torch.no_grad():
            nn.init.orthogonal_(self.emb.weight, gain=2.2)
            self.route.bias[:S].fill_(-3.5)
            # Start as a one-hop relay. Every possible token, including
            # punctuation, has the same two-back routing prior modulo S.
            # These are initial conditions only. All parameters train.
            self.cell.weight.mul_(.2)
            self.cell.weight[:, D:].add_(torch.eye(D))
            if paired:
                self.route.weight[:S].copy_(self.emb.weight[:S]+self.emb.weight[S:])
            self.route.weight[S:2*S].copy_(self.route.weight[:S])

    def step(self, token, state=None):
        x = self.emb(token)
        if state is None:
            state = (torch.zeros_like(x), torch.zeros_like(x),
                     x.new_zeros(len(x), ROWS, S, D))
        prev, first, old = state
        one = torch.tanh(self.cell(torch.cat([x, prev], -1)))
        two = torch.tanh(self.cell(torch.cat([one, first], -1)))
        g = self.route(two)
        write = g[:, :S].sigmoid().unsqueeze(-1)
        read = g[:, S:].softmax(-1)[:, :S]
        port = old[:, 0] + write*(x[:, None]-old[:, 0])
        cells = torch.cat([port[:, None], old[:, :-1]], dim=1)
        memory = (cells[:, -1] * read[..., None]).sum(dim=1)
        return self.head(two) + F.linear(memory, self.emb.weight), (x, one, cells)

    def forward(self, tokens, return_routes=False):
        # Parallel equivalent of the online recurrence for a fresh episode.
        # A stored vector survives all later gates until the observation time.
        x = self.emb(tokens)
        batch, length, width = x.shape
        h = x
        for _ in range(2):
            left = F.pad(h[:, :-1], (0, 0, 1, 0))
            h = torch.tanh(self.cell(torch.cat([h, left], -1)))
        g = self.route(h)
        w = g[:, :, :S].transpose(1, 2)
        q = g[:, :, S:].softmax(-1)[:, :, :S]
        log_survival = F.logsigmoid(-w).cumsum(-1)
        # Four synchronous hops separate the writers and readers.
        ii = torch.arange(length, device=x.device)
        valid = ii[None, :] <= (ii[:, None] - (ROWS-1))
        end = F.pad(log_survival[:, :, :-(ROWS-1)], (ROWS-1, 0))[:, :, -length:]
        delta = end.unsqueeze(-1)-log_survival.unsqueeze(-2)
        survival = torch.exp(delta.masked_fill(~valid, -torch.inf))
        scores = ((survival * w.sigmoid().unsqueeze(-2)) * q.transpose(1, 2).unsqueeze(-1)).sum(1)
        memory = torch.bmm(scores, x)
        out = self.head(h) + F.linear(memory, self.emb.weight)
        if return_routes:
            return out, g[:, -3, S:].softmax(-1)
        return out
