"""Re-score the unchanged Language NCA 1.0 pilot worlds, never the new blind panel."""
import gzip
import hashlib
import json
from pathlib import Path
from collections import Counter
import numpy as np
import torch

from lnca.cells import Grid
from lnca.planner import Planner, load_planner
from lnca.runtime import exact, parse_query
from .archive_worlds import worlds, reference, PROTOCOL

ROOT = Path(__file__).resolve().parents[1]
OLD = ROOT/'fixtures/old.jsonl.gz'
CHECKSUM = '6f42af2ef7f733b98fbc549a2f061588c97d8630b47701012ee207167b8f4318'
WEIGHTS = ROOT/'weights/extended-11.npz'
OUT = ROOT/'results'
VARIANTS = PROTOCOL['variants']


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def snapshot():
    # Ignore browser presentation code added after the exported weights.
    first = (ROOT/'viewer/weights.js').read_bytes().splitlines()[0]
    return dict(archive=sha(OLD), planner=sha(WEIGHTS), cells=sha(ROOT/'weights/cells.json'),
                decoder_export=hashlib.sha256(first).hexdigest(), protocol=sha(Path(__file__)))


def path(store, plan):
    return store.trace(*plan) if plan else []


def triples(steps):
    return [[s['person'], s['field'], s['value']] for s in steps]


def build_grid(events):
    grid = Grid(ticks=7, rule='learned')
    for op, s, p, f, v in events:
        if op == 'WRITE':
            grid.write(s, p, f, v)
        elif op == 'RETRACT':
            grid.retract(s, p, f)
        else:
            raise ValueError(op)
    return grid


def final(trace):
    # Preserve the archive's final-value convention even when no plan was emitted.
    return trace[-1][2] if trace else 'Unknown'


def measure(groups):
    n = len(groups)
    rows = [x for g in groups for x in g]
    result = dict(worlds=n, plans=sum(g[0]['correct_plan'] for g in groups),
                  old_plans=sum(g[0]['old_correct_plan'] for g in groups),
                  missing_plans=sum(g[0]['plan'] is None for g in groups),
                  wrong_event_streams=sum(not x['events_ok'] for x in rows))
    for method in rows[0]['paths']:
        ok = lambda x: final(x['paths'][method]) == x['expected']
        trace = lambda x: x['paths'][method] == x['oracle']
        result[method] = dict(pairs=sum(ok(g[0]) and ok(g[1]) for g in groups),
                              pair_traces=sum(trace(g[0]) and trace(g[1]) for g in groups),
                              full_traces=sum(map(trace, rows)), branches=len(rows),
                              **{v:sum(ok(g[i]) for g in groups) for i,v in enumerate(VARIANTS)})
    return result


def paired(groups):
    def success(g, mode):
        return int(all(final(x['paths'][mode]) == x['expected'] for x in g[:2]))
    diff = np.array([success(g, 'new_grid')-success(g, 'old_exact') for g in groups])
    rng = np.random.default_rng(11391)
    boots = np.concatenate([rng.choice(diff,(100,len(diff)),replace=True).mean(1) for _ in range(100)])
    return dict(gained=int((diff>0).sum()), lost=int((diff<0).sum()), difference=float(diff.mean()),
                interval=np.quantile(boots,[.025,.975]).round(6).tolist(), seed=11391, resamples=10000)


def run():
    if not __debug__:
        raise RuntimeError('Enable assertions')
    torch.set_num_threads(2)
    before = snapshot()
    assert before['archive'] == CHECKSUM
    with gzip.open(OLD, 'rt', encoding='utf8') as source:
        archive = [json.loads(line) for line in source]
    assert len(archive) == 3000
    # One question per world. No actions, test labels or other metadata reach the planner.
    planner = Planner(load_planner(WEIGHTS, 'cpu'))
    queries = [(a['question'], a['registry']) for a in archive[::5]]
    guessed = planner.infer(queries)
    assert len(guessed) == 600
    rows = []
    for j,(a,w) in enumerate(zip(archive, worlds('test'), strict=True)):
        assert (w['world'],w['variant'],w['depth']) == (a['world'],a['variant'],a['depth'])
        assert w['variant'] == VARIANTS[j%5]
        assert w['q'][1:] == queries[j//5] == (a['question'],a['registry'])
        assert [[s,t] for s,t,_ in w['texts']] == a['transcript']
        gold = [list(x) for x in w['path']]
        assert gold == a['paths']['oracle'] and w['answer'] == a['expected']
        assert reference(w['events'],w['plan']) == w['path']
        writes = a['writes']
        assert ([tuple(x) for x in writes] == w['events']) == a['events_ok']
        prior = parse_query(a['plan'])
        plan, _ = guessed[j//5]
        assert (prior==w['plan']) == a['plan_ok']
        db = exact(writes)
        assert triples(path(db,prior)) == a['paths']['exact']
        assert db.digest() == a['before'] == a['after']
        assert triples(path(db,w['plan'])) == a['paths']['gold_plan']
        new_exact = path(db,plan)
        assert [list(x) for x in reference(writes,plan)] == triples(new_exact)
        grid = build_grid(writes)
        new_grid = path(grid,plan)
        assert new_grid == new_exact, w['world']
        old_new = triples(path(grid,prior))
        assert old_new == a['paths']['exact']
        gold_plan = triples(path(grid,w['plan']))
        assert gold_plan == a['paths']['gold_plan']
        # Reconstruct correct events independently of the old predictions.
        correct = build_grid(w['events']) if not a['events_ok'] else grid
        gold_writes = triples(path(correct,plan))
        assert gold_writes == [list(x) for x in reference(w['events'],plan)]
        assert triples(path(correct,w['plan'])) == gold
        paths = dict(old_exact=a['paths']['exact'],old_grid=a['paths']['grid'],
                     old_plan_new_grid=old_new, new_exact=triples(new_exact),
                     new_grid=triples(new_grid), supplied_plan=gold_plan,
                     supplied_writes=gold_writes)
        rows.append(dict(world=w['world'], variant=w['variant'], depth=w['depth'],
                         old_correct_plan=a['plan_ok'], correct_plan=plan==w['plan'],
                         plan=plan, events_ok=a['events_ok'], expected=w['answer'],
                         oracle=gold, paths=paths, sources=[x['sources'] for x in new_grid]))
    groups = [rows[i:i+5] for i in range(0,len(rows),5)]
    assert snapshot() == before
    summary = dict(inputs=before, totals=measure(groups), paired=paired(groups),
                   by_depth={depth:measure([g for g in groups if g[0]['depth']==depth]) for depth in range(1,7)})
    assert summary['totals']['old_exact']['pairs'] == 288
    assert summary['totals']['supplied_plan']['pairs'] == 583
    failures = Counter()
    for g in groups:
        if not all(final(x['paths']['new_grid'])==x['expected'] for x in g[:2]):
            failures['plan' if not g[0]['correct_plan'] else 'writes'] += 1
    summary['pair_errors_grouped_by_first_issue'] = dict(failures)
    lines = ''.join(json.dumps(x,separators=(',',':'))+'\n' for x in rows)
    (OUT/'regression.jsonl.gz').write_bytes(gzip.compress(lines.encode(), mtime=0))
    (OUT/'regression.json').write_bytes((json.dumps(summary,indent=2)+'\n').encode())
    print(summary['totals'])
    print(summary['paired'],failures)
    for k,s in summary['by_depth'].items():
        print(k,s['old_exact']['pairs'],s['new_grid']['pairs'],s['plans'],s['new_grid']['full_traces'])


if __name__=='__main__':
    run()
