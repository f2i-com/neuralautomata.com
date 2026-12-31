"""A small word encoder with positional and adjacent-token features, shared by both arms."""
import re
from functools import lru_cache

import torch
from torch import nn
from torch.nn import functional as F

WIDTH, BUCKETS, POSITIONS = 64, 2048, 192
TOKEN = re.compile(r"[a-z0-9]+|[^\sa-z0-9]")


@lru_cache(maxsize=16384)
def token_id(text):
    value = 2166136261
    for byte in text.encode():
        value = ((value ^ byte) * 16777619) & 0xffffffff
    return 1 + value % BUCKETS


@lru_cache(maxsize=32768)
def words(text):
    return TOKEN.findall(text.lower())


def encode_turns(case):
    # This boundary accepts ONLY the visible window and question.
    query = words(case["question"])
    seqs = [["<q>", *query], ["<none>"]]
    features = [[0., 0., 0., 1.]]
    q = set(query)
    n = len(case["history"])
    for i, t in enumerate(case["history"]):
        user = words(t["user"])
        seqs.append(["<user>", *user, "<answer>", *words(t["assistant"]), "<end>"])
        features.append([(i + 1) / n, (n - i - 1) / 12, len(q & set(user)) / max(1, len(q)), 0.])
    return seqs, features


def data(cases, device, labels=None):
    encoded = [encode_turns(case) for case in cases]
    if labels is not None:
        # Append training candidates only after constructing evidence features.
        assert len(cases) == len(labels) and all(c["id"] == l["id"] for c, l in zip(cases, labels))
        candidates = [[words(text) for text in row["answers"]] for row in labels]
    else:
        candidates = [[]] * len(cases)
    slots = max(len(feat) for seqs, feat in encoded)
    length = max(len(seq) for (seqs, _), ends in zip(encoded, candidates) for seq in seqs + ends)
    assert length <= POSITIONS
    toks = torch.zeros((len(cases), slots + 1 + len(candidates[0]), length), dtype=torch.long)
    meta = torch.zeros(len(cases), slots, 4)
    support = torch.zeros(len(cases), slots)
    for i, ((seqs, feat), ends) in enumerate(zip(encoded, candidates)):
        sequences = seqs + [[]] * (slots - len(feat)) + ends
        toks[i] = torch.tensor([[token_id(token) for token in seq] + [0] * (length - len(seq)) for seq in sequences])
        meta[i, :len(feat)] = torch.tensor(feat)
        if labels is not None:
            targets = [1 + k for k in labels[i]["support"]] or [0]
            assert min(targets) >= 0 and max(targets) < len(feat)
            support[i, targets] = 1
    inputs = toks, meta
    if labels is not None:
        inputs += (support, torch.tensor([l["correct"] for l in labels]))
    return tuple(x.to(device) for x in inputs)


class Selector(nn.Module):
    def __init__(self):
        super().__init__()
        self.embed = nn.Embedding(BUCKETS + 1, WIDTH, padding_idx=0)
        self.position = nn.Parameter(torch.randn(POSITIONS, WIDTH) * .25)
        self.prev = nn.Parameter(torch.randn(WIDTH) * .25)
        self.following = nn.Parameter(torch.randn(WIDTH) * .25)
        self.scorer = nn.Sequential(nn.Linear(WIDTH * 3 + 4, WIDTH), nn.Tanh(), nn.Linear(WIDTH, 1))
        self.context = nn.Sequential(nn.Linear(WIDTH * 2, WIDTH), nn.Tanh())
        self.choice = nn.Linear(WIDTH, WIDTH)

    def encode(self, ids):
        e = self.embed(ids)
        x = e + self.position[:e.shape[-2]]
        x = x + self.prev * F.pad(e[..., :-1, :], (0, 0, 1, 0))
        x = x + self.following * F.pad(e[..., 1:, :], (0, 0, 0, 1))
        mask = ids.ne(0).unsqueeze(-1)
        return (torch.tanh(x) * mask).sum(-2) / mask.sum(-2).clamp_min(1).sqrt()

    def evidence(self, ids, meta):
        """One logit for none followed by one per turn. No answer input."""
        hidden = self.encode(ids)
        query, turns = hidden[:, :1], hidden[:, 1:]
        valid = ids[:, 1:, 0].ne(0)
        features = torch.cat([turns, query.expand_as(turns), turns * query, meta], dim=-1)
        logits = self.scorer(features).squeeze(-1).masked_fill(~valid, -1e4)
        return logits, valid, query.squeeze(1), turns

    def rank(self, ids, meta):
        boundary = 1 + meta.shape[1]
        logits, valid, query, turns = self.evidence(ids[:, :boundary], meta)
        pooled = (torch.softmax(logits, 1).unsqueeze(-1) * turns).sum(1)
        context = self.context(torch.cat([query, pooled], dim=-1))
        replies = self.choice(self.encode(ids[:, boundary:]))
        scores = (context.unsqueeze(1) * replies).sum(-1) / WIDTH ** .5
        return scores, logits, valid


def objectives(model, batch):
    tokens, meta, support, correct = batch
    ranks, logits, valid = model.rank(tokens, meta)
    ce = F.cross_entropy(ranks, correct)
    bce = F.binary_cross_entropy_with_logits(logits, support, reduction="none")
    ev = ((bce * valid).sum(1) / valid.sum(1)).mean()
    wins = (ranks.gather(1, correct[:, None]) > ranks).sum(1) == ranks.shape[1] - 1
    return ce, ev, wins.view(-1, 2).all(1).sum()


def choose(scores, costs, cap):
    """An abstention wins ties. Retain turns above the midpoint of none and the best."""
    none, *turns = scores
    cutoff = (max(scores) + none) / 2
    selection = []
    for i in sorted(range(len(turns)), key=lambda i: (turns[i], i), reverse=True):
        if turns[i] > cutoff and costs[i] <= cap:
            selection.append(i)
            cap -= costs[i]
    return sorted(selection)
