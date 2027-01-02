"""Replay public 1.15 cases with both application writers. No XDB writes or test-time training.

Both panels were known during development. "Original" is the first 1.15 test.
"Revised" is the later, distinct test with 736 exact decisions in the released app.
Run normally from the 1.16 directory. Only --extract needs a sibling 1.15 checkout.
"""
import argparse
from collections import Counter, defaultdict
import gzip
import json

import torch

from lnca.io import ROOT, digest, write
from revision.writer import Writer115
from review115 import reviewed
from writer116 import Writer116, reviewed116
from .continuity114 import proposal, read, records


PANELS = {
    'original': ('previous115', 'results/traces115.jsonl.gz',
                 'a5589fc290dd27ca71b76d676744d0629e6d71bc5cf7127a9e70deb2ef9e2424'),
    'revised': ('revised115', 'revision/traces.jsonl.gz',
                'c2a188e6f1f352f515e9a751df22843b9cd59c45c970c0f1dffbd47618424471'),
}
FIELDS = ('variant', 'id', 'field', 'reg', 'events', 'text', 'source', 'year',
          'expected', 'seq', 'original', 'replacement')
TYPES = ('quote', 'report', 'mixed', 'question', 'short', 'keep')
EDIT = ('quote', 'mixed', 'short')


def extract():
    """Keep the inputs and reference decisions. Discard previous model outputs."""
    for dest, name, sha in PANELS.values():
        path = ROOT.parent / 'language-nca-1.15' / name
        assert digest(path) == sha
        with gzip.open(path) as f:
            rows = [{k: r[k] for k in FIELDS} for r in map(json.loads, f)]
        assert len(rows) == 864
        data = ''.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) + '\n'
                       for r in rows).encode('utf8')
        with (ROOT / 'eval' / (dest + '.jsonl.gz')).open('wb') as out:
            with gzip.GzipFile(filename='', mode='wb', fileobj=out, mtime=0) as f:
                f.write(data)


def eligible(ps):
    """A reviewable write can still be refused. ASK also needs an affirmative reply."""
    return [p for p in ps if p['mode'] != 'check' and p['status'] in ('ASK', 'REVIEW')]


def decode(model, check, inputs):
    return [proposal(check(d, x[1])) for d, x in zip(model.details(inputs), inputs, strict=True)]


def score(rows, answers, baseline):
    # All counts refer to individual requests. Wrong counts a wrong address or
    # replacement as well as any prospective change in a no-change case.
    counts = defaultdict(Counter)
    for r, ps, before in zip(rows, answers, baseline, strict=True):
        want = r['expected']
        writes = eligible(ps)
        exact = ps == want
        correct = bool(want) and len(writes) == 1 and dict(writes[0], status='REVIEW') == want[0]
        for k in ['all', r['variant'], 'edit' if want else 'leave']:
            counts[k].update(n=1, exact=int(exact), silent=int(not ps),
                             eligible=int(bool(writes)), correct_if_confirmed=int(correct),
                             unwanted=int(bool(writes) and not want),
                             wrong=int(bool(writes) and not correct),
                             gained=int(exact and before != want), lost=int(not exact and before == want))
    return dict(counts)


def panel(name, models):
    rows = records(PANELS[name][0])
    assert len(rows) == 864
    assert [r['variant'] for r in rows] == list(TYPES) * 144
    for r in rows:
        gold = dict(status='REVIEW', mode='correction', op=r['replacement'], seq=r['seq'])
        assert r['expected'] == ([gold] if r['variant'] in EDIT else [])
        assert any(e['seq'] == r['seq'] and e['action'] == r['original'] for e in r['events'])
    inputs = [([r['text']], r['reg'], r['source'], r['year'], r['events']) for r in rows]
    predictions = {k: decode(model, check, inputs) for k, (model, check) in models.items()}
    return {k: score(rows, values, predictions['1.15']) for k, values in predictions.items()}


def transfer(models):
    """Redo the 16 known paired tests from the 1.15 application."""
    assert digest(ROOT / 'eval/transfer115.json') == '9ce62a2326aa0fb4d52daf4011223de7f65871a04ef53a85bc8ab4c139914fdb'
    pairs = read('eval/transfer115.json')
    assert len(pairs) == 16
    reg = {'Alice': 'P0'}
    prior = dict(seq=1, year=2012, action=['WRITE', 'S0', 'P0', 'city', 'Perth'])
    gold = [dict(mode='correction', status='REVIEW', seq=1, op=['WRITE', 'S0', 'P0', 'city', 'Sydney'])]
    inputs = [([r[k]], reg, 'S0', 2018, [prior]) for r in pairs for k in ('change', 'leave')]
    result = {}
    for label, (model, check) in models.items():
        answers = decode(model, check, inputs)
        totals = defaultdict(Counter)
        details = []
        for i in range(16):
            a, b = answers[2*i:2*i+2]
            kind = ('reported', 'question', 'direction', 'hypothetical')[i // 4]
            right = a == gold
            possible = len(a) == 1 and a[0]['op'] == gold[0]['op'] and a[0]['status'] in ('ASK', 'REVIEW')
            for key in ('all', kind):
                totals[key].update(n=1, exact=int(right and not b), correct=int(right),
                                   after_yes=int(possible), silent=int(not b), unwanted=int(bool(eligible(b))))
            details.append(dict(id=i+1, kind=kind, change=a, leave=b))
        result[label] = dict(pairs=dict(totals), details=details)
    return result


def run():
    torch.set_num_threads(2)
    w = Writer116()
    models = {'1.15': (Writer115(initial=w.base.initial), reviewed), '1.16': (w, reviewed116)}
    report = {name: panel(name, models) for name in PANELS}
    report['transfer'] = transfer(models)
    assert report['revised']['1.15']['all']['exact'] == 736
    assert report['transfer']['1.15']['pairs']['all']['unwanted'] == 2
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--extract', action='store_true', help='Refresh the data from 1.15 before scoring.')
    if parser.parse_args().extract:
        extract()
    result = run()
    write(ROOT / 'results/continuity116.json', result)
    for name in PANELS:
        for label, stats in result[name].items():
            print(name, label, stats['all'])
    for label, stats in result['transfer'].items():
        print('transfer', label, stats['pairs']['all'], 'hypothetical', stats['pairs']['hypothetical'])
