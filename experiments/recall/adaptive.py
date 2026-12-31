"""Confidence-triggered local copying on the scatter trials in lesions.py."""
import argparse
import csv
from pathlib import Path
from statistics import fmean

import numpy as np
import torch

from cellular import ROWS, S
from dialogue import batch
from evaluate import QUERY, _advance
from lesions import N, TEST_SEED, consolidate, order
from train import SEEDS, make


THRESHOLD = .90
LIMIT = 4
LOSSES = (0, 25, 50, 75, 100)


def predict(model, query, cells):
    # Always start with blank local context. Query updates are discarded.
    blank = cells.new_zeros(len(cells), cells.size(-1))
    logits, _ = _advance(model, query, (blank, blank, cells))
    return logits.softmax(-1).amax(-1), logits.argmax(-1)


def adaptive(model, query, cells, missing):
    confidence, pred = predict(model, query, cells)
    steps = torch.zeros(len(query), dtype=torch.long)
    passes = torch.ones_like(steps)
    waiting = torch.arange(len(query))
    for _ in range(LIMIT):
        waiting = waiting[confidence[waiting] < THRESHOLD]
        if not len(waiting):
            break
        # Take a private copy for just the stories that have not stopped.
        subset, mask = cells[waiting], missing[waiting]
        changed = consolidate(subset, mask, 1).bool()
        waiting = waiting[changed]
        if not len(waiting):
            break
        cells[waiting], missing[waiting] = subset[changed], mask[changed]
        steps[waiting] += 1
        confidence[waiting], pred[waiting] = predict(model, query[waiting], cells[waiting])
        passes[waiting] += 1
    assert torch.equal(passes, steps + 1)
    return confidence, pred, steps, passes


@torch.inference_mode()
def run(runs, out, lesions):
    torch.set_num_threads(1)
    with lesions.open(newline='') as f:
        reference = {(int(r['seed']), int(r['percent']), int(r['repair_limit'])): r
                     for r in csv.DictReader(f) if r['pattern'] == 'scatter'}
    z, old = (torch.from_numpy(x) for x in batch(np.random.default_rng(TEST_SEED), N, updates=2))
    prefix, query, answer = z[:, :-QUERY], z[:, -QUERY:-3], z[:, -3]
    updated = answer != old
    orders = torch.tensor([order(i+1, 'scatter') for i in range(N)])
    rows = []
    for seed in SEEDS:
        ckpt = torch.load(runs / f'cellular-{seed}.pt', map_location='cpu', weights_only=True)
        assert ckpt['seed'] == seed
        model = make('cellular').eval()
        model.load_state_dict(ckpt['model'])
        original = _advance(model, prefix)[1][-1]
        for percent in LOSSES:
            loss = torch.zeros(N, ROWS*S, dtype=torch.bool)
            loss.scatter_(1, orders[:, :ROWS*S*percent//100], True)
            loss = loss.reshape(N, ROWS, S)
            for policy in ('none', 'adaptive', 'full'):
                cells, missing = original.clone(), loss.clone()
                cells[missing] = 0
                if policy == 'adaptive':
                    confidence, pred, steps, passes = adaptive(model, query, cells, missing)
                else:
                    limit = LIMIT if policy == 'full' else 0
                    steps = consolidate(cells, missing, limit)
                    confidence, pred = predict(model, query, cells)
                    passes = torch.ones_like(steps)
                hits = pred == answer
                stale = int(((pred == old) & updated).sum())
                row = dict(seed=seed, percent=percent, policy=policy, n=N,
                           correct=int(hits.sum()), accuracy=int(hits.sum())/N,
                           updated_n=int(updated.sum()), stale=stale, stale_rate=stale/int(updated.sum()),
                           mean_rounds=int(steps.sum())/N, mean_passes=int(passes.sum())/N,
                           mean_remaining=int(missing.sum())/N,
                           confident_errors=int(((confidence >= THRESHOLD) & ~hits).sum()))
                for k in range(LIMIT+1):
                    row[f'rounds_{k}'] = int((steps == k).sum())
                if policy != 'adaptive':
                    ref = reference[seed, percent, limit]
                    for metric in ('n', 'correct', 'accuracy', 'updated_n', 'stale',
                                   'stale_rate', 'mean_rounds', 'mean_remaining'):
                        assert row[metric] == float(ref[metric]), (row, metric)
                rows.append(row)
    out.mkdir(exist_ok=True, parents=True)
    with (out / 'adaptive.csv').open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    for percent in LOSSES:
        for policy in ('none', 'adaptive', 'full'):
            subset = [r for r in rows if r['percent'] == percent and r['policy'] == policy]
            stats = [fmean(r[key] for r in subset) for key in
                     ('accuracy', 'stale_rate', 'mean_rounds', 'mean_passes', 'mean_remaining')]
            print(percent, policy, *stats, sum(r['confident_errors'] for r in subset))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--lesions', type=Path, default=Path(__file__).with_name('lesions.csv'))
    args = parser.parse_args()
    run(args.runs, args.out, args.lesions)
