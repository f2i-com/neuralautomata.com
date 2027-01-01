"""Replay standard read plans and a fixed dated prompt on the cellular grid."""
from collections import Counter, defaultdict
import json

import torch

from chat import execute
from history17 import snapshot
from lnca.io import ROOT, write
from reader16 import Reader16
from reader17 import Reader17
from .worlds import middle, paired

ORIGINAL, CUTOFF, EDIT = 2011, 2012, 2016
PREFIX = f'For ticket 2020, as of {CUTOFF}, '
SCENES = ('original', 'changed', 'missing', 'conflict')


def scenarios(row, dated):
    """Each change is independent. The dated control sees the entire changed history."""
    events = [(ORIGINAL, *event) for event in row['events']]
    if 'changes' not in row:
        yield 'original', events, row['oracle']
        return
    original, changed, missing, conflict = row['oracle']
    assert original[-1]['value'] != changed[-1]['value']
    assert missing[-1]['value'] == 'Unknown' and conflict[-1]['value'] == 'Conflict'
    if dated:
        yield 'historical', events + [(EDIT, *row['changes'][1])], original
        return
    for name, edit, expected in zip(SCENES, row['changes'], row['oracle'], strict=True):
        yield name, events + ([(EDIT, *edit)] if edit else []), expected


def evaluate(rows, reader, dated=False):
    items = [((PREFIX if dated else '') + r['question'], r['registry']) for r in rows]
    outputs = reader.details(items, explain=False)
    totals = Counter()
    depths = defaultdict(Counter)
    failures = []
    for row, (question, registry), output in zip(rows, items, outputs, strict=True):
        plan = output['plan']
        year = output.get('year')
        correct_scope = year == (CUTOFF if dated else None) and not output.get('ambiguous', False)
        correct_plan = plan == row['gold']
        matches = {}
        for name, events, expected in scenarios(row, dated):
            trace = execute(snapshot(events, year), plan, registry.values()) if plan else []
            for step in trace:
                step['sources'].sort()
            matches[name] = int(trace == expected)
        passed = correct_scope and correct_plan and all(matches.values())
        metrics = dict(n=1, correct=int(passed), plan=int(correct_plan), scope=int(correct_scope),
                       veto=int(output['rejected']), no_plan=int(plan is None), **matches)
        totals.update(metrics)
        depths[str(len(row['gold'][1]))].update(metrics)
        if not passed:
            failures.append(dict(id=row['id'], question=question, expected_plan=row['gold'],
                                 plan=plan, year=year, veto=output['rejected'],
                                 ambiguous=output.get('ambiguous', False),
                                 failed_paths=[name for name, ok in matches.items() if not ok]))
    return dict(total=totals, by_depth=depths, failures=failures)


def main():
    torch.set_num_threads(2)
    protocol = json.loads((ROOT / 'eval/protocol.json').read_bytes())
    pairs = list(paired(protocol))
    triples = list(middle())
    assert Counter(len(r['gold'][1]) for r in pairs) == dict.fromkeys(range(1, 7), 100)
    assert len(triples) == 2700
    result = dict(paired={}, middle={})
    previous, current = Reader16(), Reader17()
    for version, reader in [('1.6', previous), ('1.7', current)]:
        for key, rows in [('paired', pairs), ('middle', triples)]:
            report = evaluate(rows, reader)
            result[key][version] = report
            print(key, version, dict(report['total']), flush=True)
    result['dated'] = dict(version='1.7', prefix=PREFIX, original_year=ORIGINAL, edit_year=EDIT,
                           target_year=CUTOFF, **evaluate(pairs, current, dated=True))
    print('dated', dict(result['dated']['total']), flush=True)
    write(ROOT / 'results/preservation17.json', result)


if __name__ == '__main__':
    main()
