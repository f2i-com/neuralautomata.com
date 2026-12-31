"""Paired memory loss at the last visit boundary of 512 preference stories.

Run python -B experiments/recall/lesions.py --runs checks/recall-final --out experiments/recall
Cells restored counts filled positions. A copied older vector can still carry
the wrong colour if the newest write was lost before it spread down its line.
"""
import argparse
import csv
from pathlib import Path

import numpy as np
import torch

from cellular import ROWS, S
from dialogue import VISIT, VOCAB, batch
from evaluate import QUERY, _advance
from train import SEEDS, make


TEST_SEED, N = 270314, 512


def order(seed, pattern):
    """Exactly the repair.mjs shuffle, including the unsigned 32-bit LCG."""
    ids = list(range(S if pattern == 'banks' else ROWS*S))
    for i in range(len(ids)-1, 0, -1):
        seed = (1664525*seed + 1013904223) & 0xffffffff
        j = (seed*(i+1)) >> 32
        ids[i], ids[j] = ids[j], ids[i]
    if pattern == 'banks':
        return [r*S+b for b in ids for r in range(ROWS)]
    return ids


def consolidate(cells, missing, limit):
    """Fill from adjacent known cells simultaneously, favouring younger donors."""
    steps = torch.zeros(len(cells), dtype=torch.long)
    for _ in range(limit):
        younger = missing[:, 1:] & ~missing[:, :-1]
        older = missing[:, :-1] & ~missing[:, 1:]
        older[:, 1:] &= ~younger[:, :-1]
        active = younger.any((1, 2)) | older.any((1, 2))
        if not active.any():
            break
        steps += active
        # Masks above refer to the previous round. No newly filled location
        # can be a donor until the next round.
        cells[:, 1:][younger] = cells[:, :-1][younger]
        cells[:, :-1][older] = cells[:, 1:][older]
        missing[:, 1:][younger] = False
        missing[:, :-1][older] = False
    return steps


@torch.inference_mode()
def measure(runs, out):
    torch.set_num_threads(1)
    z, old = (torch.from_numpy(x) for x in batch(np.random.default_rng(TEST_SEED), N, updates=2))
    prefix, query, answer = z[:, :-QUERY], z[:, -QUERY:-3], z[:, -3]
    assert (query[:, 0] == VISIT).all() and (query[:, -1] == VOCAB.index('?')).all()
    # Both rewrites have the form Now NAME VERB COLOUR .  Only one token has
    # passed since the second colour, compared to six since the first.
    assert (prefix[:, [-10, -5]] == VOCAB.index('Now')).all()
    updated = answer != old
    first, latest = (query[:, 3] == prefix[:, i] for i in (-9, -4))
    assert updated.sum() == N//2 and torch.equal(first | latest, updated)
    groups = dict(updated=updated, unchanged=~updated, first=first, latest=latest)
    orders = {p: torch.tensor([order(i+1, p) for i in range(N)]) for p in ('scatter', 'banks')}
    rows = []
    for seed in SEEDS:
        ckpt = torch.load(runs / f'cellular-{seed}.pt', weights_only=True, map_location='cpu')
        assert ckpt['seed'] == seed
        model = make('cellular').eval()
        model.load_state_dict(ckpt['model'])
        _, state = _advance(model, prefix)
        prev, one, original = state
        context = (torch.zeros_like(prev), torch.zeros_like(one))
        continuous = _advance(model, query, state)[0].argmax(-1)
        cold = _advance(model, query)[0].argmax(-1)
        print(seed, 'uninterrupted', int((continuous == answer).sum()), 'cold', int((cold == answer).sum()), '/', N)
        for pattern, sequence in orders.items():
            for percent in (0, 25, 50, 75, 100):
                count = int(ROWS*S*percent/100+.5)
                loss = torch.zeros((N, ROWS*S), dtype=torch.bool)
                loss.scatter_(1, sequence[:, :count], True)
                loss = loss.reshape(N, ROWS, S)
                for limit in (0, 4):
                    cells, missing = original.clone(), loss.clone()
                    cells[missing] = 0
                    steps = consolidate(cells, missing, limit)
                    if limit:
                        assert torch.equal(missing, loss.all(1, keepdim=True).expand_as(loss))
                    remaining = missing.sum().item()/N
                    predicted = _advance(model, query, (*context, cells))[0].argmax(-1)
                    if percent == 100:
                        assert torch.equal(predicted, cold)
                    hits = predicted == answer
                    stale = int(((predicted == old) & updated).sum())
                    row = dict(seed=seed, pattern=pattern, percent=percent, repair_limit=limit,
                               mean_rounds=steps.sum().item()/N, mean_restored=count-remaining,
                               mean_remaining=remaining, n=N, correct=int(hits.sum()),
                               accuracy=int(hits.sum())/N, stale=stale, stale_rate=stale/int(updated.sum()))
                    for key, mask in groups.items():
                        n, correct = int(mask.sum()), int((hits & mask).sum())
                        row.update({key+'_n': n, key+'_correct': correct, key+'_accuracy': correct/n})
                    rows.append(row)
    out.mkdir(parents=True, exist_ok=True)
    with (out / 'lesions.csv').open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=rows[0], lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    measure(args.runs, args.out)
