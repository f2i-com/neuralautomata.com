"""Paired typed-memory probes using the released Recall 1.11 implementation."""
from hashlib import sha256
import json
from pathlib import Path
import random
import sys

from lnca.cells import Grid
from .archive_worlds import reference

ROOT = Path(__file__).resolve().parents[1]
RECALL = ROOT.parent / 'recall-nca-1.11'
PIN = 'cbf4c021319e75fbc78e6f1a79aac934626369c6f32a1a111fe8b618713c5e76'
SEED = 110111


def sha(path):
    return sha256(path.read_bytes()).hexdigest()


def load_recall():
    manifest = RECALL / 'SHA256SUMS'
    if sha(manifest) != PIN:
        raise ValueError('Unrecognised Recall 1.11 release')
    for item in manifest.read_text(encoding='utf8').splitlines():
        expected, name = item.split('  ', 1)
        if sha(RECALL / name) != expected:
            raise ValueError('Reference mismatch in ' + name)
    sys.path.insert(0, str(RECALL))
    from dialogue import Reader, Session
    return Reader, Session


def worlds():
    rng = random.Random(SEED)
    for depth in range(1, 7):
        for trial in range(4):
            people = rng.sample([f'P{i}' for i in range(12)], 12)
            verbs = ['trusts', 'follows', 'helps']
            fields = rng.choices(verbs, k=depth-1) + ['city']
            sources = rng.choices(['S0', 'S1', 'S2', 'S3'], k=depth)
            old, new, alternate, other = rng.sample(['Hobart', 'Sydney', 'Perth', 'Darwin'], 4)
            writes = [('WRITE', sources[i], people[i], fields[i], people[i+1])
                      for i in range(depth-1)]
            target = (sources[-1], people[depth-1], 'city')
            writes.append(('WRITE', *target, old))
            rng.shuffle(writes)
            # At most seven people are needed for the path and alternate leaf.
            noise = [('WRITE', f'S{i%4}', people[7+i%5], rng.choice(verbs), rng.choice(people))
                     for i in range(32)]
            rival = f'S{(int(sources[-1][1])+1)%4}'
            phases = [
                ('initial', writes),
                ('retained', noise),
                ('overwritten', [('WRITE', *target, new)]),
                ('disputed', [('WRITE', rival, *target[1:], other)]),
                ('resolved', [('RETRACT', rival, *target[1:], '')]),
                ('erased', [('RETRACT', *target, '')]),
            ]
            if depth > 1:
                phases.append(('redirected', [
                    ('WRITE', sources[-1], people[depth], 'city', alternate),
                    ('WRITE', sources[-2], people[depth-2], fields[-2], people[depth])
                ]))
            yield f'{depth}-{trial}', (people[0], fields), phases


def field(name):
    return 'lives' if name == 'city' else name


def update(grid, session, event):
    op, source, person, relation, value = event
    if op == 'WRITE':
        grid.write(source, person, relation, value)
    else:
        grid.retract(source, person, relation)
    check = session.put(dict(person=person, source=source, relation=field(relation),
                             value=value, act='report' if op == 'WRITE' else 'withdraw', error=''))
    if check['error']:
        raise RuntimeError(check['error'])
    session.wait(6)  # put has already run tick one


def probe(grid, session, plan):
    start, fields = plan
    branch = session.copy()
    branch.ask_path(dict(start=start, fields=list(map(field, fields))))
    prior = [(h['person'], 'city' if h['relation'] == 'lives' else h['relation'], h['answer'])
             for h in branch.last_hops]
    current = [(h['person'], h['field'], h['value']) for h in grid.trace(*plan)]
    if branch.ticks-session.ticks != 7*len(prior):
        raise RuntimeError('Unexpected Recall read clock')
    return current, prior


def run():
    Reader, Session = load_recall()
    readers = [Reader(i) for i in range(1, 6)]
    rows = []
    for world, plan, phases in worlds():
        history = []
        sessions = [Session(r) for r in readers]
        grids = [Grid() for _ in readers]
        for phase, events in phases:
            history.extend(events)
            expected = reference(history, plan)
            results = []
            for g, s in zip(grids, sessions):
                for event in events:
                    update(g, s, event)
                results.append(probe(g, s, plan))
            current = results[0][0]
            if not all(a == current for a, b in results):
                raise RuntimeError('Grid changed between paired runs')
            rows.append(dict(world=world, phase=phase, writes=len(history), expected=expected,
                             language=current, recall=[b for a, b in results],
                             language_bytes=grids[0].nbytes, recall_bytes=sessions[0].bank.nbytes))

    def counts(items):
        return dict(probes=len(items), language=sum(r['language']==r['expected'] for r in items),
                    recall_by_seed=[sum(r['recall'][i]==r['expected'] for r in items)
                                    for i in range(len(readers))])
    summary = {phase: counts([r for r in rows if r['phase']==phase])
               for phase in dict.fromkeys(r['phase'] for r in rows)}
    summary['all'] = counts(rows)
    print(summary)
    print('Peak payload', max(x['language_bytes'] for x in rows), max(x['recall_bytes'] for x in rows))
    data = dict(seed=SEED, recall_seeds=[r.seed for r in readers], recall_manifest=PIN,
                language_cells=sha(ROOT/'weights/cells.json'), script=sha(Path(__file__)),
                oracle=sha(ROOT/'eval/archive_worlds.py'), exact_traces=summary, probes=rows)
    (ROOT/'results/recall-control.json').write_text(
        json.dumps(data, separators=(',', ':'))+'\n', encoding='utf8')


if __name__ == '__main__':
    run()
