"""Replay temporary cell erasure on original and new Recall dialogues.

python -B experiments/phrasing/robustness.py --runs runs --out replay
The original prompts, masks and policies are those in experiments/recall.
The second set uses 32 batches of 16 stories with both template sets held out.
"""
import argparse
import csv
from collections import defaultdict
from pathlib import Path
from statistics import fmean

import numpy as np
import torch

from dialogues import COLOUR, NAME, VISIT, batch
from shared import ROWS, S, SEEDS, make
from adaptive import LIMIT, LOSSES, THRESHOLD, adaptive, predict
from dialogue import batch as original_batch
from evaluate import _advance
from lesions import N, TEST_SEED, consolidate, order


class Probe:
    """Adapt Recall 1's three-part probe state to Recall 2's five-part state."""
    def __init__(self, model):
        self.model = model

    def step(self, token, state):
        if len(state) == 3:
            blank = state[0]
            state = (*state, blank.new_zeros(len(token), 2, blank.size(-1)),
                     blank.new_zeros(len(token), 2, 1))
        return self.model.step(token, state)


def stories(mode):
    rng = np.random.default_rng(TEST_SEED)
    if mode == 'original':
        yield original_batch(rng, N, updates=2)
    else:
        assert mode == 'both' and N == 32*16
        for _ in range(32):
            yield batch(rng, 16, updates=2, mode='both')


def contexts(model, mode):
    # No padding. Regroup only after assigning each story its original mask ID.
    grouped = defaultdict(list)
    start = 0
    for tokens, initial in stories(mode):
        z, old = torch.from_numpy(tokens), torch.from_numpy(initial)
        visits = (z == VISIT).nonzero()[:, 1].reshape(len(z), 2)
        assert (visits == visits[0]).all()
        updates, final = visits[0].tolist()
        prefix, query, target = z[:, :final], z[:, final:-3], z[:, -3]
        assert (query[:, 0] == VISIT).all() and (query[:, -1] == 3).all()
        names = z[(NAME <= z) & (z < COLOUR)].reshape(len(z), 11)
        latest = names[:, -1] == names[:, -2]
        first = names[:, -1] == names[:, -3]
        assert torch.equal(first | latest, old != target)
        assert ((prefix[:, updates:] == 2).sum(1) == 2).all()
        state = _advance(model, prefix)[1]
        cells = state[2]
        mask_id = torch.arange(start, start+len(z))
        start += len(z)
        grouped[query.size(1)].append((cells, mask_id, query, target, old, first, latest))
    assert start == N
    return [tuple(torch.cat(group) for group in zip(*rows)) for rows in grouped.values()]


def score(probe, groups, loss, policy):
    counts = defaultdict(int)
    for original, idx, query, target, old, first, latest in groups:
        cells, missing = original.clone(), loss[idx]
        cells[missing] = 0
        if policy == 'adaptive':
            confidence, pred, steps, passes = adaptive(probe, query, cells, missing)
        else:
            limit = LIMIT if policy == 'full' else 0
            steps = consolidate(cells, missing, limit)
            if limit:
                assert torch.equal(missing, loss[idx].all(1, keepdim=True).expand_as(missing))
            confidence, pred = predict(probe, query, cells)
            passes = torch.ones_like(steps)
        if loss[idx].all():
            cold = _advance(probe.model, query)[0].argmax(-1)
            assert torch.equal(pred, cold)
        hits = pred == target
        counts['correct'] += int(hits.sum())
        counts['confident_errors'] += int((~hits & (confidence >= THRESHOLD)).sum())
        counts['stale'] += int(((old != target) & (pred == old)).sum())
        counts['rounds'] += int(steps.sum())
        counts['passes'] += int(passes.sum())
        counts['remaining'] += int(missing.sum())
        for group, mask in [('updated', old != target), ('unchanged', old == target),
                            ('first', first), ('latest', latest)]:
            counts[group+'_n'] += int(mask.sum())
            counts[group+'_correct'] += int((mask & hits).sum())
    assert counts['updated_n'] == counts['unchanged_n'] == N//2
    row = dict(n=N, correct=counts['correct'], accuracy=counts['correct']/N,
               stale=counts['stale'], stale_rate=counts['stale']/counts['updated_n'],
               confident_errors=counts['confident_errors'], mean_rounds=counts['rounds']/N,
               mean_passes=counts['passes']/N, mean_remaining=counts['remaining']/N)
    for group in ('updated', 'unchanged', 'first', 'latest'):
        n, correct = counts[group+'_n'], counts[group+'_correct']
        row.update({group+'_n': n, group+'_correct': correct, group+'_accuracy': correct/n})
    return row


@torch.inference_mode()
def measure(runs, seeds=SEEDS):
    torch.set_num_threads(1)
    rows = []
    orders = {p: torch.tensor([order(i+1, p) for i in range(N)]) for p in ('scatter', 'banks')}
    for seed in seeds:
        record = torch.load(runs / f'cellular-{seed}.pt', weights_only=True, map_location='cpu')
        assert record['seed'] == seed
        model = make('cellular').eval()
        model.load_state_dict(record['model'])
        probe = Probe(model)
        for mode in ('original', 'both'):
            groups = contexts(model, mode)
            for pattern, sequence in orders.items():
                for percent in LOSSES:
                    loss = torch.zeros(N, ROWS*S, dtype=torch.bool)
                    loss.scatter_(1, sequence[:, :ROWS*S*percent//100], True)
                    loss = loss.reshape(N, ROWS, S)
                    for policy in ('none', 'adaptive', 'full'):
                        stats = score(probe, groups, loss, policy)
                        if pattern == 'banks' or percent in (0, 100):
                            if policy == 'none':
                                reference = stats
                            assert stats == reference
                        rows.append(dict(seed=seed, mode=mode, pattern=pattern, percent=percent,
                                         policy=policy, **stats))
            print('Checked', seed, mode, flush=True)
    return rows


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    rows = measure(args.runs)
    args.out.mkdir(exist_ok=True, parents=True)
    with (args.out / 'robustness.csv').open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    print('50% loss, mean accuracy / stale rate / copying rounds / question passes / total confident errors')
    for mode in ('original', 'both'):
        for pattern in ('scatter', 'banks'):
            for policy in ('none', 'adaptive', 'full'):
                subset = [r for r in rows if r['mode'] == mode and r['pattern'] == pattern
                          and r['percent'] == 50 and r['policy'] == policy]
                print(mode, pattern, policy,
                      *(fmean(r[k] for r in subset) for k in
                        ('accuracy', 'stale_rate', 'mean_rounds', 'mean_passes')),
                      sum(r['confident_errors'] for r in subset))
