"""Compare released plans on archived questions, without reading a memory."""
from collections import Counter, defaultdict
import json
import random
import re

import torch

from lnca.io import ROOT, write
from lnca.tokens import GROUPS, PERSON, SOURCE
from reader16 import Reader16
from reader17 import Reader17

NAMES = 'Véla Jorun Sámi Alvie Ceri Jelka Flint Esmé Lysna Marit Zoya Deniz Tova Quinn Keita Diya Miro Belen'.split()
SEEDS = {'v16/panel': 160731, 'v16/temporal': 160732, 'v15/unsupported': 150732}
YEAR = re.compile(r'\b[0-9]{4}\b')
# These prompts name a month, season, or position within the year.
WITHIN_YEAR = {'T002', 'T005', 'T007', 'T009', 'T010', 'T013', 'T014', 'T019',
               'T020', 'T025', 'T030', 'T034', 'T037', 'T038'}


def load(path):
    return json.loads((ROOT / 'fixtures' / (path + '.json')).read_bytes())


def registry(r, start):
    people = [start] + r.sample([x for x in NAMES if x.casefold() != start.casefold()], 11)
    r.shuffle(people)
    return dict(zip(people, r.sample(PERSON, 12), strict=True))


def sample(path):
    """Replay the random draws in 1.6 eval.score.sample to preserve every registry."""
    r = random.Random(SEEDS[path])
    pairs = {}
    for row in load(path):
        name = row['start']
        reg = registry(r, name)
        if 'pair' in row:
            # The original sampler consumed both draws, then shared the first registry.
            reg = pairs.setdefault(row['pair'], reg)
            assert name in reg
        else:
            fields = row['fields']
            r.sample([p for p in PERSON if p != reg[name]], 11)
            r.sample(GROUPS[fields[-1]], 2)
            # One shared source, two paths with independent later sources.
            for _ in range(2 * len(fields) - 1):
                r.choice(SOURCE)
            r.shuffle(list(range(2 * len(fields) - 1)))
        yield row, reg


def questions():
    cases = defaultdict(list)
    for row, reg in sample('v16/panel'):
        cases['fresh'].append(dict(id=row['id'], text=row['question'], reg=reg,
                                   gold=(reg[row['start']], row['fields'], None)))
    for row, reg in sample('v16/temporal'):
        year, = YEAR.findall(row['past'])
        assert YEAR.findall(row['numbered']) == [year] and not YEAR.search(row['now'])
        for form in ('now', 'numbered', 'past'):
            gold = (reg[row['start']], row['fields'], int(year) if form == 'past' else None)
            cases[form].append(dict(id=row['id'], text=row[form], reg=reg, gold=gold))
    for row, reg in sample('v15/unsupported'):
        assert not YEAR.search(row['question']), 'Review any explicitly dated 1.5 items separately'
        cases['unsupported'].append(dict(id=row['id'], text=row['question'], reg=reg,
                                         reason=row['reason'], pair=row['pair']))
    assert {k: len(v) for k, v in cases.items()} == dict(fresh=120, now=48, numbered=48, past=48, unsupported=96)
    return cases


def count(rows, key):
    return sum(r[key] for r in rows)


def summarize(rows):
    report = dict(n=len(rows), veto=count(rows, 'veto'), no_plan=count(rows, 'no_plan'))
    if 'gold' in rows[0]:
        wrong = {r['id']: dict(expected=r['gold'], predicted=r['prediction'])
                 for r in rows if not r['no_plan'] and not r['exact']}
        report.update(exact=count(rows, 'exact'), wrong_plan=len(wrong),
                      by_depth=[sum(r['exact'] for r in rows if len(r['gold'][1]) == d) for d in range(1, 7)],
                      errors=[r['id'] for r in rows if not r['exact']], incorrect_plans=wrong)
    else:
        report['released'] = [r['id'] for r in rows if not r['no_plan']]
    return report


def pair_counts(rows, key):
    pairs = defaultdict(list)
    for row in rows:
        pairs[row['pair']].append(row[key])
    assert all(len(p) == 2 for p in pairs.values())
    counts = Counter(('neither', 'one', 'both')[sum(p)] for p in pairs.values())
    return dict(counts, declined=count(rows, key))


def evaluate(cases, reader):
    rows = [r for group in cases.values() for r in group]
    outputs = reader.details([(r['text'], r['reg']) for r in rows], explain=False)
    for row, output in zip(rows, outputs, strict=True):
        plan = output['plan']
        row.update(veto=output['rejected'], no_plan=plan is None)
        if 'gold' in row:
            year = output.get('year')
            row['prediction'] = (*plan, year) if plan else None
            row['exact'] = row['prediction'] == row['gold']
            row['scope_match'] = year == row['gold'][2]
    result = {group: summarize(batch) for group, batch in cases.items()}
    triples = list(zip(cases['now'], cases['numbered'], cases['past'], strict=True))
    result['temporal'] = dict(n=len(triples),
                              current_and_id=sum(a['exact'] and b['exact'] for a, b, _ in triples),
                              all_plans=sum(a['exact'] and b['exact'] and h['exact'] for a, b, h in triples))
    if isinstance(reader, Reader17):
        result['scope_errors_before_veto'] = {
            k: [r['id'] for r in cases[k] if not r['scope_match']] for k in ('now', 'numbered', 'past')
        }
    for key, finer in [('within_year', True), ('year_only', False)]:
        batch = [r for r in cases['past'] if (r['id'] in WITHIN_YEAR) == finer]
        result['temporal'][key] = dict(n=len(batch), exact=count(batch, 'exact'))
    neg = cases['unsupported']
    reasons = sorted({r['reason'] for r in neg})
    result['by_reason'] = {k: summarize([r for r in neg if r['reason'] == k]) for k in reasons}
    for label, key in [('direct', 'veto'), ('paired', 'no_plan')]:
        result[label] = pair_counts(neg, key)
    return result


def verify_baseline(result):
    """The archived historical target was a veto. Reproduce it before rescoring."""
    scores = load('v16/scores')
    for group in ('fresh', 'now', 'numbered', 'past', 'unsupported'):
        ref = scores['models']['1.6'][group]
        got = result[group]
        assert (got['n'], got['no_plan']) == (ref['n'], ref['rejected'])
        assert got['veto'] == scores['policy']['1.6'][group]['veto']
        if 'plans' in ref:
            assert (got['exact'], got['wrong_plan'], got['by_depth']) == (ref['plans'], ref['wrong_valid'], ref['by_depth'])
    for key in ('direct', 'paired'):
        assert result[key] == scores[key]['1.6']['total']
    old = scores['temporal']['1.6']
    assert result['past']['veto'] == old['veto'] == old['n']
    assert result['temporal']['current_and_id'] == old['current_and_id'] == old['triples']


def main():
    torch.set_num_threads(2)
    cases = questions()
    old = evaluate(cases, Reader16())
    verify_baseline(old)
    new = evaluate(cases, Reader17())
    report = dict(seeds=SEEDS, models={'1.6': old, '1.7': new})
    write(ROOT / 'results/legacy17.json', report)
    for version, result in report['models'].items():
        print(version, {k: result[k]['exact'] for k in ('fresh', 'now', 'numbered', 'past')},
              result['temporal'], result['unsupported'])


if __name__ == '__main__':
    main()
