"""Historical 1.0 pilot writes, including every failed statement interpretation."""
import gzip
import hashlib
import json
import torch

from flex import DIR, Expanded
from lnca.cells import Grid
from lnca.io import ROOT, digest, write
from lnca.planner import Planner, load_planner
from lnca.roles import Reader12
from lnca.runtime import exact, parse_query
from .archive_worlds import PROTOCOL, reference, worlds

ARCHIVE = ROOT/'fixtures/old.jsonl.gz'
PIN = '6f42af2ef7f733b98fbc549a2f061588c97d8630b47701012ee207167b8f4318'
VARIANTS = PROTOCOL['variants']
BASE = 'extended-11'
HEAD = 'pooled-11'
MULTI = 'pooled_multi-11'


def snapshot():
    paths = [ROOT/f'weights/{name}.npz' for name in (BASE, HEAD)] + [DIR/f'{MULTI}.npz']
    paths += [ARCHIVE, ROOT/'weights/cells.json', ROOT/'eval/archive_worlds.py', ROOT/'eval/history.py']
    sums = {p.relative_to(ROOT).as_posix(): digest(p) for p in paths}
    first = (ROOT/'viewer/weights.js').read_bytes().splitlines()[0]
    sums['decoder_export_first_line'] = hashlib.sha256(first).hexdigest()
    return sums


def predict(items):
    readers = {BASE: Planner(load_planner(ROOT/f'weights/{BASE}.npz')),
               HEAD: Reader12(HEAD), MULTI: Expanded(MULTI)}
    return {k:[plan for plan, _ in reader.infer(items)] for k, reader in readers.items()}


def trace(db, plan):
    steps = db.trace(*plan) if plan else []
    return [(s['person'], s['field'], s['value'], sorted(s['sources'])) for s in steps]


def replay(archive, items, plans):
    grouped = []
    for j, (a, w) in enumerate(zip(archive, worlds('test'), strict=True)):
        i, b = divmod(j, len(VARIANTS))
        assert (w['world'],w['depth'],w['variant']) == (a['world'],a['depth'],a['variant'])
        assert a['variant'] == VARIANTS[b]
        assert w['q'][1:] == items[i] == (a['question'],a['registry'])
        assert [[s,t] for s,t,_ in w['texts']] == a['transcript']
        assert w['path'] == reference(w['events'],w['plan']) == list(map(tuple,a['paths']['oracle']))
        assert w['answer'] == a['expected']
        writes = a['writes']
        assert (list(map(tuple,writes)) == w['events']) == a['events_ok']
        store = exact(writes)
        grid = Grid()
        for op,s,p,f,v in writes:
            if op == 'WRITE':
                grid.write(s,p,f,v)
            elif op == 'RETRACT':
                grid.retract(s,p,f)
            else:
                raise ValueError(op)

        prior = parse_query(a['plan'])
        assert (prior == w['plan']) == a['plan_ok']
        guesses = {key: values[i] for key, values in plans.items()}
        paths = {}
        for name, plan in {'pilot_exact':prior, **guesses, 'supplied_plan':w['plan']}.items():
            steps = trace(grid,plan)
            assert steps == trace(store,plan)
            paths[name] = [step[:3] for step in steps]
            assert paths[name] == reference(writes,plan)
        assert paths['pilot_exact'] == list(map(tuple,a['paths']['exact']))
        assert paths['supplied_plan'] == list(map(tuple,a['paths']['gold_plan']))
        assert store.digest() == a['before'] == a['after']
        paths['pilot_grid'] = list(map(tuple,a['paths']['grid']))
        if b == 0:
            grouped.append(dict(world=w['world'], depth=w['depth'], branches=[], plans=guesses,
                                target=w['plan'], pilot_ok=a['plan_ok']))
        grouped[-1]['branches'].append(dict(paths=paths, expected=w['answer'], gold=w['path'],
                                            events_ok=a['events_ok']))
    return grouped


def flags(g, method, full):
    for row in g['branches']:
        steps = row['paths'][method]
        # The original final-answer metric maps a missing plan to Unknown.
        yield steps == row['gold'] if full else (steps[-1][-1] if steps else 'Unknown') == row['expected']


def measure(groups):
    keys = groups[0]['branches'][0]['paths']
    result = dict(worlds=len(groups), branches=len(groups)*len(VARIANTS),
                  incorrect_writes=sum(not row['events_ok'] for g in groups for row in g['branches']),
                  pilot_plans=sum(g['pilot_ok'] for g in groups))
    for key in keys:
        final = [list(flags(g,key,False)) for g in groups]
        full = [list(flags(g,key,True)) for g in groups]
        result[key] = dict(pairs=sum(all(v[:2]) for v in final),
                           pair_traces=sum(all(v[:2]) for v in full),
                           full_traces=sum(map(sum,full)),
                           all_five_traces=sum(all(v) for v in full),
                           answers=dict(zip(VARIANTS,map(sum,zip(*final)))),
                           traces=dict(zip(VARIANTS,map(sum,zip(*full)))))
        if key in groups[0]['plans']:
            result[key].update(plans=sum(g['plans'][key]==g['target'] for g in groups),
                               no_plan=sum(g['plans'][key] is None for g in groups))
    return result


def changes(groups, candidate):
    out = {}
    for full,metric in [(False,'pairs'),(True,'pair_traces'),(True,'full_traces')]:
        lost, gained = [], []
        for g in groups:
            baseline = list(flags(g,BASE,full))
            current = list(flags(g,candidate,full))
            if metric != 'full_traces':
                pairs = [(g['world'],all(baseline[:2]),all(current[:2]))]
            else:
                pairs = [(g['world']+'/'+variant,x,y) for variant,x,y in zip(VARIANTS,baseline,current)]
            for name,x,y in pairs:
                if x != y:
                    (lost if x else gained).append(name)
        out[metric] = dict(lost=lost,gained=gained)
    return out


def run():
    if not __debug__:
        raise RuntimeError('Run with assertions enabled')
    torch.set_num_threads(2)
    inputs = snapshot()
    assert digest(ARCHIVE) == PIN
    with gzip.open(ARCHIVE,'rt',encoding='utf8') as source:
        archive = [json.loads(line) for line in source]
    assert len(archive) == 3000
    items = [(a['question'],a['registry']) for a in archive[::len(VARIANTS)]]
    plans = predict(items)
    assert all(len(v)==600 for v in plans.values())
    groups = replay(archive,items,plans)
    totals = measure(groups)
    assert totals['pilot_exact']['pairs'] == 288 and totals['pilot_grid']['pairs'] == 0
    assert totals[BASE]['pairs'] == 583 and totals[BASE]['full_traces'] == 2962
    assert totals['incorrect_writes'] == 53
    summary = dict(inputs=inputs, totals=totals,
                   by_depth={i:measure([g for g in groups if g['depth']==i]) for i in range(1,7)},
                   versus_extended_11={k:changes(groups,k) for k in (HEAD,MULTI)},
                   plan_errors=[dict(world=g['world'], expected=g['target'], plans=g['plans'])
                                for g in groups if any(p!=g['target'] for p in g['plans'].values())])
    assert snapshot() == inputs
    write(ROOT/'results/history.json',summary)
    print(totals)


if __name__ == '__main__':
    run()
