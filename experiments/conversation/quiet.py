"""Replay Recall 4's most recent update with 0–4 quiet shifts before damage.

Run python -B experiments/conversation/quiet.py --runs runs --out replay
after restoring the Recall 4 checkpoints. Episode and bank indices are zero
based. Each mask_id is the seed for damage.order. A donor is any surviving
cell in the strongest read bank, regardless of age. missing_after counts
holes in all banks after full repair.

The raw answer is always recorded, including when the four-step policy
withholds it because no donor survived. Accuracy and stale_rate use all
episodes. answered_accuracy is blank when no answers were released.
"""
import argparse
from pathlib import Path

import numpy as np
import torch

from conversation import make, batch, S, ROWS, SEEDS
from damage import N, Probe, order
from adaptive import LIMIT, LOSSES
from lesions import consolidate
from evaluate import _advance
from benchmark import write


def stories():
    z = torch.from_numpy(batch(np.random.default_rng(270314), N, 'second', pronouns=False))
    prefix, question, target = z[:, :-9], z[:, -9:-3], z[:, -3]
    assert (question[:, 0] == 1).all() and (question[:, -1] == 3).all()
    assert torch.equal(prefix[:, -4:-2], question[:, 3:5])
    assert torch.equal(prefix[:, -2], target) and (prefix[:, -1] == 2).all()
    # Recover the previous value of this exact person and topic from the
    # history, excluding the newest statement. No answer enters the model.
    spans = prefix[:, :-4].unfold(1, 4, 1)
    same = (spans[:, :, :2] == question[:, None, 3:5]).all(-1) & (spans[:, :, 3] == 2)
    assert (same.sum(1) == 1).all()
    prior = spans[:, :, 2][same]
    assert (target != prior).all()
    return prefix, question, target, prior


def score(model, cells, question, sequence, percent):
    holes = torch.zeros(N, ROWS*S, dtype=torch.bool)
    holes.scatter_(1, sequence[:, :ROWS*S*percent//100], True)
    holes = holes.view(N, ROWS, S)
    donors = (~holes).sum(1)
    damaged = cells.clone()
    damaged[holes] = 0
    consolidate(damaged, holes, LIMIT)
    assert torch.equal(holes, (donors == 0)[:, None, :].expand_as(holes))

    # Probe starts a fresh visit with only the repaired cells. Capture the
    # model's strongest read from the question mark, before decoding.
    blank = cells.new_zeros(N, cells.size(-1))
    _, state = _advance(Probe(model), question[:, :-1], (blank, blank, damaged))
    logits, _, _, reads = model.step(question[:, -1], state, trace=True)
    bank = reads.argmax(-1)
    return (logits.argmax(-1), logits.softmax(-1).amax(-1), bank,
            donors[torch.arange(N), bank], holes.sum((1, 2)))


@torch.inference_mode()
def measure(runs, out):
    torch.set_num_threads(1)
    prefix, question, target, prior = stories()
    orders = {p: torch.tensor([order(i+1, p) for i in range(N)]) for p in ('scatter', 'banks')}
    rows, trials = [], []
    for seed in SEEDS:
        checkpoint = torch.load(runs / f'cellular-{seed}.pt', weights_only=True, map_location='cpu')
        assert checkpoint['seed'] == seed
        model = make('cellular').eval()
        model.load_state_dict(checkpoint['model'])
        cells = _advance(model, prefix)[1][2]
        for step in range(ROWS):
            if step:
                # One simultaneous local copy per row. The youngest row stays
                # fixed. No vocabulary token, focus or neural gate is applied.
                cells = torch.cat((cells[:, :1], cells[:, :-1]), dim=1)
            protected = step == ROWS-1
            if protected:
                assert torch.equal(cells, cells[:, :1].expand_as(cells))
            for pattern, sequence in orders.items():
                for percent in LOSSES:
                    if step not in (0, ROWS-1) and (pattern != 'scatter' or percent != 50):
                        continue
                    guess, confidence, bank, donors, missing = score(model, cells, question, sequence, percent)
                    hits, outdated = guess == target, guess == prior
                    blocked = (donors == 0) & protected
                    common = dict(seed=seed, case='second', pattern=pattern, percent=percent, step=step)
                    latest, stale, unavailable = map(lambda x: int(x.sum()), (hits, outdated, blocked))
                    answered = N - unavailable
                    correct = int((hits & ~blocked).sum())
                    rows.append(dict(**common, n=N, latest=latest, stale=stale, other=N-latest-stale,
                                     unavailable=unavailable, answered=answered, answered_correct=correct,
                                     accuracy=latest/N, stale_rate=stale/N, coverage=answered/N,
                                     answered_accuracy=correct/answered if answered else ''))
                    for i in range(N):
                        trials.append(dict(**common, episode=i, mask_id=i+1, target=int(target[i]),
                                           prior=int(prior[i]), prediction=int(guess[i]),
                                           score=f'{float(confidence[i]):.9g}', bank=int(bank[i]),
                                           donors=int(donors[i]), missing_after=int(missing[i]),
                                           outcome='latest' if hits[i] else 'stale' if outdated[i] else 'other',
                                           decision='unavailable' if blocked[i] else 'answer'))
        print(seed, 'complete', flush=True)
    out.mkdir(parents=True, exist_ok=True)
    write(out, 'quiet.csv', rows)
    write(out, 'quiet-trials.csv', trials)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--runs', type=Path, required=True)
    p.add_argument('--out', type=Path, default=Path(__file__).parent)
    args = p.parse_args()
    measure(args.runs, args.out)
