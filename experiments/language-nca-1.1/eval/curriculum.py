"""Train separate gate replicas with paired examples. The released model is read-only."""
from concurrent.futures import ProcessPoolExecutor
from itertools import product
import json

import torch
from torch.nn.functional import pad, one_hot

from train_cells import ROOT, START, SIZE
from lnca.io import digest, write

SEEDS = (111, 211, 311)
DEV = 112
TEST = 111410
STEPS = 320
DIRECT = (4,)*STEPS
PROGRESSIVE = (1,)*80 + (2,)*80 + (4,)*160


def command(theta, live, pulse):
    # Identical to train_cells.episode at side=4, with distance + 1 active ticks.
    side = live.size(1)
    slope, threshold, latch, floor = theta
    injection = pad(pulse[:,None,None], (0,0,0,side-1,0,side-1))
    signal = torch.zeros_like(live)
    for tick in range(2*side-1):
        if tick == 0:
            u = injection
        else:
            north = pad(signal[:, :-1], (0,0,0,0,1,0))
            west = pad(signal[:, :, :-1], (0,0,1,0))
            u = torch.maximum(north, west)
        signal = (slope*u - threshold.abs()).relu().tanh()
        gate = (latch * signal.amax(-1, keepdim=True) - floor.abs()).relu().tanh()
        live = live + gate * (signal - live)
    for _ in range(2):
        silent = (slope*torch.zeros_like(live) - threshold.abs()).relu().tanh()
        keep = (latch * silent.amax(-1, keepdim=True) - floor.abs()).relu().tanh()
        live = live + keep * (silent - live)
    return live


def stream(theta, side, aux, rng, n=SIZE):
    live = torch.zeros(n, side, side, 13)
    truth = torch.zeros(n, 13)
    losses, hits = [], []
    shared = tuple(theta)
    for t in range(3):
        index = torch.randint(1, 13, (n,), generator=rng)
        if t:
            index[::5] = 0
        code = one_hot(index, 13).float()
        weak = torch.rand(n, 1, generator=rng) < .25
        gain = torch.rand(n, 1, generator=rng)
        gain = torch.where(weak, gain*.3, .65+.35*gain)
        truth = torch.where(weak, truth, code)
        live = command(shared, live, code*gain)
        err = ((live-truth[:,None,None])**2).sum(-1)
        losses.append(err[:, -1, -1].mean() + aux*err.mean())
        hits.append(((live[:, -1, -1]>.5)==truth.bool()).all(-1))
    return torch.stack(losses).mean(), torch.stack(hits)


@torch.no_grad()
def evaluate(theta, seed, n):
    # All evaluations score 4x4 SE only, regardless of current size or loss.
    loss, hits = stream(theta, 4, 0, torch.Generator().manual_seed(seed), n)
    return dict(exact=int(hits.sum()), total=hits.numel(), exact_last=int(hits[-1].sum()),
                streams=n, mse_sum=float(loss))


@torch.no_grad()
def sensitivity(theta):
    # Preserve the original report on a weak edit and change it on a valid edit.
    n = 1001
    live = torch.zeros(n,4,4,13)
    incoming = torch.zeros(n,13)
    incoming[:,1] = 1
    live = command(theta, live, incoming)
    assert (live[:,-1,-1,1]>.5).all()
    incoming.zero_()
    incoming[:,2] = torch.arange(n)/1000
    row = command(theta, live, incoming)[:,-1,-1]
    strength, choice = row.max(1)
    old = (strength>.5) & (choice==1)
    new = (strength>.5) & (choice==2)
    return dict(weak_retained=int(old[:301].sum()), weak_total=301,
                valid_edited=int(new[650:].sum()), valid_total=351,
                last_old_gain=float(old.nonzero().max())/1000,
                first_new_gain=float(new.nonzero().min())/1000,
                unknown_count=int((strength<=.5).sum()),
                sweep=[dict(gain=i/1000, old=float(row[i,1]), new=float(row[i,2]))
                       for i in range(0,1001,10)])


def fit(settings):
    seed, progressive, aux = settings
    torch.set_num_threads(2)
    theta = torch.tensor(START, requires_grad=True)
    optimizer = torch.optim.Adam([theta], lr=.025)
    rng = torch.Generator().manual_seed(seed)
    schedule = PROGRESSIVE if progressive else DIRECT
    curve = []
    ops = 0
    for step in range(STEPS+1):
        if step % 10 == 0:
            curve.append(dict(step=step, cell_updates=ops, **evaluate(theta, DEV, SIZE)))
        if step < STEPS:
            side = schedule[step]
            loss, _ = stream(theta, side, aux, rng)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            ops += SIZE*3*(2*side+1)*side**2
    result = dict(seed=seed, progressive=progressive, auxiliary=aux, learned=theta.tolist(),
                  training_cell_updates=ops, development=curve, test=evaluate(theta, TEST, 4096),
                  gain=sensitivity(theta))
    if settings == (111, False, .1):
        original = json.loads((ROOT/'weights/cells.json').read_text())['learned']
        result['max_deviation_from_frozen'] = float((theta.detach()-torch.tensor(original)).abs().max())
    first = next((x for x in curve if x['exact']==x['total']), None)
    print(settings, 'first full', first, 'test', result['test'],
          'gain', {k:v for k,v in result['gain'].items() if k!='sweep'},
          'ops', ops, 'delta', result.get('max_deviation_from_frozen'), flush=True)
    return result


def main():
    frozen = ROOT/'weights/cells.json'
    checksum = digest(frozen)
    with ProcessPoolExecutor(max_workers=4) as pool:
        runs = list(pool.map(fit, product(SEEDS, (False, True), (0., .1))))
    assert checksum == digest(frozen)
    write(ROOT/'results/curriculum.json',
          dict(script=digest(__file__), frozen=checksum, dev_seed=DEV, test_seed=TEST, steps=STEPS,
               batch=SIZE, commands=3, schedule_direct=[320], schedule_progressive=[80,80,160],
               runs=runs))


if __name__ == '__main__':
    main()
