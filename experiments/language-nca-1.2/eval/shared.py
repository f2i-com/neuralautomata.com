"""Capacity, interference and edit controls. Only typed facts reach the memories."""
import copy
from collections import Counter
from itertools import combinations, product
import random
import numpy as np

from shared import Shared
from lnca.cells import Grid
from lnca.tokens import SOURCE, PERSON, FIELDS, GROUPS
from lnca.io import ROOT, digest, write

SEED = 120441
STREAMS = 12
WIDTHS = [8, 16, 32, 64, 128, 256]
LOADS = [1, 4, 8, 16, 32, 64, 128, 256]
ALL = list(product(SOURCE,PERSON,FIELDS))


def probe(g, address):
    source, person, field = address
    return g.read(person,field,source)


def other(field, value):
    values = GROUPS[field]
    return values[(values.index(value)+1)%len(values)]


def check_transit():
    rec = ('S0','P1','city')
    checks = {}
    for ticks in range(1,8):
        g = Shared(32, SEED, ticks)
        g.write(*rec,'Perth')
        checks[ticks] = probe(g,rec)
    assert list(checks.values()) == ['Unknown']*6+['Perth']
    g.blocked = [3,6,9,12]
    g.write(*rec,'Hobart')
    assert probe(g,rec) == 'Perth'
    g.blocked = []
    g.write(*rec,'Hobart')
    assert probe(g,rec) == 'Hobart'
    g.state[15] = 0
    assert probe(g,rec) == 'Unknown'
    # A unit key projects to the same 13-vector as an isolated address would.
    g = Shared(32, SEED)
    plane = Grid()
    error = 0.
    for value, gain in [('Perth',1.),('Sydney',.2),('Hobart',.8),(None,1.)]:
        for cell in [g,plane]:
            if value:
                cell.write(*rec,value,gain)
            else:
                cell.retract(*rec,gain)
        projection = np.einsum('i,nij->nj',g.key(*rec),g.state)
        error = max(error,float(np.abs(projection-plane.planes[rec]).max()))
    assert error < 1.e-5
    # Deliberate equal-code demonstration, separate from all random streams.
    first = ('S2','P0','city')
    second = ('S2','P10','city')
    g = Shared(8, SEED)
    assert np.array_equal(g.code(*first),g.code(*second))
    example = []
    for addr,value in [(first,'Perth'),(second,'Hobart')]:
        g.write(*addr,value)
        example.append([probe(g,k) for k in (first,second)])
    assert example == [['Perth','Perth'],['Hobart','Hobart']]
    alias = dict(width=8, first=first, second=second, observed=example)
    return dict(equal_code_example=alias, arrival=checks, cut_edit='Perth', unblocked='Hobart', erased_output='Unknown',
                max_single_fact_projection_error=error)


def load_stream(width, trial):
    rng = random.Random(SEED+trial)
    order = rng.sample(ALL,len(ALL))
    g = Shared(width,SEED+1000+trial) if width else Grid()
    codes = Counter()
    truth = {}
    for n,address in enumerate(order[:max(LOADS)],1):
        value = rng.choice(GROUPS[address[2]])
        truth[address] = value
        g.write(*address,value)
        if width:
            bits = g.code(*address)
            # Equal and opposite codes occupy the same projection direction.
            codes[min(bits.tobytes(),(1-bits).tobytes())] += 1
        if n not in LOADS:
            continue
        entries = list(truth)
        good = [probe(g,k)==truth[k] for k in entries]
        false_reports = sum(probe(g,k)!='Unknown' for k in order[n:])
        aliases = sum(v*(v-1)//2 for v in codes.values())
        branch = copy.deepcopy(g)
        target = entries[0]
        new = other(target[2],truth[target])
        branch.write(*target,new)
        edited = probe(branch,target)
        stable = [k for k,ok in zip(entries[1:],good[1:]) if ok]
        lost = sum(probe(branch,k)!=truth[k] for k in stable)
        branch.retract(*target)
        after = probe(branch,target)
        yield n, dict(streams=1, positive=n, correct=sum(good), negative=len(ALL)-n,
                      false_reports=false_reports, clean=int(all(good) and not false_reports),
                      aliases=aliases, oldest_correct=int(good[0]), edited=int(edited==new),
                      stale_after_edit=int(edited==truth[target]), erased=int(after=='Unknown'),
                      correct_others=len(stable), others_lost_after_edit=lost,
                      others_lost_after_both=sum(probe(branch,k)!=truth[k] for k in stable))


def chain(width, trial, depth):
    rng = random.Random(SEED+10000+depth*100+trial)
    people = rng.sample(PERSON,depth)
    fields = rng.choices(['trusts','helps','follows'],k=depth-1)+['city']
    sources = rng.choices(SOURCE,k=depth)
    old,new = rng.sample(GROUPS['city'],2)
    last = (sources[-1],people[-1],'city')
    rival = (rng.choice([s for s in SOURCE if s!=last[0]]), *last[1:])
    writes = [(sources[i],people[i],fields[i],people[i+1]) for i in range(depth-1)]+[(*last,old)]
    rng.shuffle(writes)
    g = Shared(width,SEED+20000+depth*100+trial) if width else Grid()
    for fact in writes:
        g.write(*fact)
    counts = {}
    # Unqualified reads search every source. Count spurious corroboration as an error.
    for phase in ('original','edited','disputed','resolved','erased'):
        answer, evidence = old, [last[0]]
        if phase == 'edited':
            g.write(*last,new)
            answer = new
        if phase == 'disputed':
            g.write(*rival,old)
            answer,evidence = 'Conflict',sorted([last[0],rival[0]])
        if phase == 'resolved':
            g.retract(*rival)
            answer = new
        if phase == 'erased':
            g.retract(*last)
            answer,evidence = 'Unknown',[]
        path = g.trace(people[0],fields)
        want = [(p,f,v,[s]) for p,f,v,s in zip(people,fields,people[1:],sources)]
        want.append((people[-1],'city',answer,evidence))
        got = [(t['person'],t['field'],t['value'],sorted(t['sources'])) for t in path]
        counts[phase] = int(got == want)
    counts.update(all_five=int(all(counts.values())), worlds=1)
    return counts


def run():
    if not __debug__:
        raise RuntimeError('Enable assertions')
    sources = ['shared.py','eval/shared.py','lnca/cells.py','weights/cells.json']
    results = dict(inputs={s:digest(ROOT/s) for s in sources}, seed=SEED, streams=STREAMS,
                   controls=check_transit(), stores={})
    for width in [0,*WIDTHS]:
        loads = {n:Counter() for n in LOADS}
        paths = {d:Counter() for d in (2,4,6)}
        for trial in range(STREAMS):
            for n,metrics in load_stream(width,trial):
                loads[n].update(metrics)
        for depth in paths:
            for trial in range(48):
                paths[depth].update(chain(width,trial,depth))
        for n,row in loads.items():
            row['array_bytes'] = (width or n)*16*13*4
        if not width:
            assert all(row['clean']==row['edited']==row['erased']==STREAMS for row in loads.values())
            assert all(row['all_five']==row['worlds'] for row in paths.values())
        label = str(width) if width else 'isolated'
        results['stores'][label] = dict(loads=loads, paths=paths)
        print(label, [r['correct'] for r in loads.values()], [r['all_five'] for r in paths.values()],
              flush=True)
    write(ROOT/'results/shared.json',results)


if __name__ == '__main__':
    run()
