"""Comparison models only. Neither is called by the NCA."""
import math
import torch
from torch import nn


class GRU(nn.Module):
    def __init__(self, vocab, d, outputs=4):
        super().__init__()
        self.emb = nn.Embedding(vocab, d)
        self.core = nn.GRU(d, d, batch_first=True)
        self.out = nn.Linear(d, outputs)

    def forward(self, tokens, *, sequence=False):
        features, _ = self.core(self.emb(tokens))
        return self.out(features if sequence else features[:, -1])


class Transformer(nn.Module):
    def __init__(self, vocab, d, hidden, outputs=4, depth=1):
        super().__init__()
        self.emb = nn.Embedding(vocab, d)
        self.layer = nn.TransformerEncoderLayer(d, 2, hidden, dropout=0., batch_first=True)
        self.extra = nn.ModuleList(nn.TransformerEncoderLayer(d, 2, hidden, dropout=0., batch_first=True)
                                   for _ in range(depth-1))
        self.out = nn.Linear(d, outputs)
        pos = torch.arange(512)[:, None]*torch.exp(-math.log(10000)*torch.arange(0, d, 2)/d)
        self.register_buffer("pos", torch.stack((pos.sin(), pos.cos()), -1).flatten(1), persistent=False)
        self.register_buffer("mask", torch.ones(512, 512, dtype=torch.bool).triu(1), persistent=False)

    def forward(self, tokens, *, sequence=False):
        t = tokens.shape[1]
        x = self.layer(self.emb(tokens)+self.pos[:t], src_mask=self.mask[:t, :t])
        for layer in self.extra:
            x = layer(x, src_mask=self.mask[:t, :t])
        return self.out(x if sequence else x[:, -1])
