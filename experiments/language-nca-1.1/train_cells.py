"""Fit the pulse and replacement gates through six edges, pauses and overwrites."""
import argparse
import json
from pathlib import Path
import torch

ROOT = Path(__file__).resolve().parent
START = (1.02, .015, 1., .1)
SEED = 111
SIZE = 96


def episode(theta, rng):
    # Batch of isolated command streams. The seed controls both channel and gain.
    n = SIZE
    live = torch.zeros(n, 4, 4, 13)
    truth = torch.zeros(n, 13)
    losses = []
    hits = []
    slope, threshold, latch, floor = theta
    pad = torch.nn.functional.pad
    for t in range(3):
        index = torch.randint(1, 13, (n,), generator=rng)
        if t:
            # Explicit erasure writes channel 0. A faint impulse is noise, not an erasure.
            index[::5] = 0
        code = torch.nn.functional.one_hot(index, 13).float()
        weak = torch.rand(n, 1, generator=rng) < .25
        gain = torch.rand(n, 1, generator=rng)
        gain = torch.where(weak, gain*.3, .65+.35*gain)
        truth = torch.where(weak, truth, code)
        injection = pad((gain * code)[:, None, None], (0, 0, 0, 3, 0, 3))
        signal = torch.zeros_like(live)
        for tick in range(7):
            if tick == 0:
                u = injection
            else:
                north = pad(signal[:, :-1], (0,0,0,0,1,0))
                west = pad(signal[:, :, :-1], (0,0,1,0))
                u = torch.maximum(north, west)
            signal = (slope*u - threshold.abs()).relu().tanh()
            gate = (latch * signal.amax(-1, keepdim=True) - floor.abs()).relu().tanh()
            live = live + gate * (signal - live)
        # No information passes during silence. The zero-input fixed point is exact.
        for _ in range(2):
            silent = (slope*torch.zeros_like(live) - threshold.abs()).relu().tanh()
            keep = (latch * silent.amax(-1, keepdim=True) - floor.abs()).relu().tanh()
            live = live + keep * (silent - live)
        err = ((live-truth[:,None,None])**2).sum(-1)
        losses.append(err[:,3,3].mean() + .1*err.mean())
        hits.append(((live[:,3,3]>.5)==truth.bool()).all(-1).float().mean())
    return torch.stack(losses).mean(), torch.stack(hits).mean()


def train(steps=320):
    torch.set_num_threads(2)
    theta = torch.tensor(START, requires_grad=True)
    optimizer = torch.optim.Adam([theta], lr=.025)
    rng = torch.Generator().manual_seed(SEED)
    history = []
    for step in range(steps+1):
        if step % 40 == 0 or step == steps:
            with torch.no_grad():
                error, hits = episode(theta, torch.Generator().manual_seed(SEED+1))
                point = dict(step=step, loss=float(error), exact=float(hits), parameters=theta.tolist())
                print(point, flush=True)
                history.append(point)
        if step < steps:
            loss, _ = episode(theta, rng)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
    params = dict(version=1, initial=list(START), learned=theta.tolist(), seed=SEED,
                  steps=steps, batch=SIZE, commands=3, channels=13)
    (ROOT/'weights/cells.json').write_text(json.dumps(params, indent=2)+'\n', encoding='utf8', newline='\n')
    (ROOT/'results/cell-training.json').write_text(json.dumps(history, indent=2)+'\n', encoding='utf8', newline='\n')
    return params


def embed(params):
    p = ROOT/'viewer/cells.js'
    raw = p.read_text(encoding='utf8')
    before,tail = raw.split('const params = ')
    _,after = tail.split(';',1)
    payload = json.dumps({k:[int(v) if v.is_integer() else v for v in params[k]] for k in ['initial','learned']},separators=(',',':'))
    p.write_text(before+'const params = '+payload+';'+after,encoding='utf8',newline='\n')


def measure():
    import csv
    from itertools import product
    from time import perf_counter
    from statistics import median
    import random
    import numpy as np
    from lnca.cells import Grid
    from lnca.tokens import SOURCE, PERSON, FIELDS, GROUPS
    from lnca.io import write,digest
    out = ROOT/'results'
    cities = GROUPS['city']
    cases = list(product(SOURCE,PERSON,cities))
    rows,summary = [],{}
    for mode in ['learned','fixed','untrained']:
        for ticks,mask in [(1,[]),(4,[]),(6,[]),(7,[]),(14,[]),(7,[0]),(7,[6]),(7,[15]),(7,[3,6,9,12])]:
            label = mode+'-'+str(ticks)+'-'+(''.join(map(str,mask)) or 'intact')
            count=0
            for s,p,v in cases:
                g = Grid(ticks,mode)
                g.blocked = mask
                g.write(s,p,'city',v)
                observed = g.read(p,'city')
                count += observed==v
                rows.append(dict(rule=mode,ticks=ticks,blocked=' '.join(map(str,mask)),source=s,
                                  person=p,city=v,value=observed,ok=int(observed==v),
                                  latch=g.frames[-1][-1],pulse=g.pulses[min(6,ticks-1)][15]))
            summary[label] = count
    with (out/'cell-city.csv').open('w',encoding='utf8',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    details = []
    timings = {}
    sweeps = {}
    for mode in ('learned','fixed','untrained'):
        rng = random.Random(111919)
        counts = {}
        for i in range(100):
            g = Grid(rule=mode)
            a,b,c = rng.sample(cities,3)
            p = rng.choice(PERSON)
            s,t = rng.sample(SOURCE,2)
            g.write(s,p,'city',a)
            key = (s,p,'city')
            original = g.planes[key].copy()
            def record(variant,want):
                got = g.read(p,'city')
                counts[variant] = counts.get(variant,0)+int(got==want)
                return dict(variant=variant,expected=want,actual=got,ok=got==want)
            observations = [record('initial',a)]
            # Fill all unrelated keys except competing values at this address.
            keys = [k for k in product(SOURCE,PERSON,FIELDS) if k[1:]!=(p,'city')]
            rng.shuffle(keys)
            for j,(src,sub,f) in enumerate(keys,1):
                g.write(src,sub,f,rng.choice(GROUPS[f]))
                if j in [1,16,64,284]:
                    observations.append(record('after_'+str(j),a))
            assert np.array_equal(original,g.planes[key])
            g.write(s,p,'city',b)
            observations.append(record('edited',b))
            g.write(t,p,'city',c)
            observations.append(record('disputed','Conflict'))
            g.retract(t,p,'city')
            observations.append(record('after_withdrawal',b))
            g.retract(s,p,'city')
            observations.append(record('erased','Unknown'))
            g.write(s,p,'city',a)
            observations.append(record('restored',a))
            # An incomplete wave cannot undo a previously completed write.
            g.blocked = [3,6,9,12]
            g.write(s,p,'city',b)
            observations.append(record('edit_with_cut',b))
            details.append(dict(mode=mode,world=i,person=p,source=s,other=t,observations=observations))
        amplitudes = []
        for strength in np.linspace(0,1,21):
            g = Grid(rule=mode)
            g.write('S0','P0','city','Perth')
            g.write('S0','P0','city','Hobart',float(strength))
            amplitudes.append(dict(amplitude=float(strength),answer=g.read('P0','city'),
                                   at_corner=g.planes['S0','P0','city'][15,:3].tolist()))
        sweeps[mode] = dict(correct=counts,gain=amplitudes)
        g = Grid(rule=mode)
        times = []
        for _ in range(6):
            t=perf_counter()
            for s,p,v in cases:g.write(s,p,'city',v)
            u=perf_counter()
            for s,p,v in cases:g.read(p,'city')
            times.append(((u-t)*1e6/len(cases),(perf_counter()-u)*1e6/len(cases)))
        timings[mode] = dict(write_us=median(x[0] for x in times[1:]),read_us=median(x[1] for x in times[1:]))
    raw = out/'cell-retention.jsonl'
    raw.write_text(''.join(json.dumps(r,separators=(',',':'))+'\n' for r in details),encoding='utf8',newline='\n')
    metrics = dict(sha256=digest(ROOT/'weights/cells.json'),city_cases_per_condition=len(cases),city_correct=summary,
                   retention_worlds_per_mode=100,seed=111919,retention=sweeps)
    write(out/'cell-metrics.json',metrics)
    write(out/'cell-latency.json',timings)
    print(summary,flush=True)
    print({k:v['correct'] for k,v in sweeps.items()},flush=True)
    print(timings,flush=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--steps',type=int,default=320)
    parser.add_argument('--measure',action='store_true')
    args=parser.parse_args()
    if args.measure:
        measure()
    else:
        embed(train(args.steps))
