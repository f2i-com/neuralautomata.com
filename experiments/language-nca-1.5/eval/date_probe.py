"""Fixed city/date contrasts for the two deployed readers. Run as python -m eval.date_probe."""
import json
import re
from collections import Counter
from itertools import chain

import torch

import policy14
import reader15
from contrast import examples
from tasks14 import mixed_stream
from lnca.io import ROOT, digest, write

YEARS = (2012, 1965, 1979, 2025, 1999, 2018)
# Each pair changes the requested time while retaining the subject and city field.
DATED = {
    'what': ('What city is home to {x}?', 'What city was home to {x} in {y}?'),
    'which': ('Which city is home to {x}?', 'Which city was home to {x} in {y}?'),
    'front': ('As of today, what city does {x} live in?', 'As of {y}, what city did {x} live in?'),
    'call': ('Name the city {x} calls home today.', 'Name the city {x} called home back in {y}.'),
    'record': ('Give me the current city of residence of {x}.', 'Give me the city of residence of {x} as it stood in {y}.'),
    'suffix': ('Which city is home to {x} as of today?', 'Which city is home to {x} as of {y}?'),
}
UNDATED = {
    'tense': ('Where does {x} live?', 'Where did {x} live?'),
    'earlier': ('What is the current home city of {x}?', 'What was the former home city of {x}?'),
}
VERSIONS = ('1.4', '1.5')


def contexts():
    # Replay the exact Lance demo chain at each original depth. Only the start slot matters.
    for depth in (6, 5, 4, 3):
        rels = ['trusts', 'helps', 'follows', 'trusts', 'helps'][:depth - 1]
        parts = ['Find the person helped by the person trusted by Lance.']
        parts += ['Find the person ' + f + ' by that person.'
                  for f in ['followed', 'trusted', 'helped'][:depth - 3]]
        yield f'lab{depth}', {'Lance': 'P7'}, ' '.join(parts) + ' ', 'that person', rels
    yield 'direct', {'Talia': 'P8'}, '', 'Talia', []
    yield 'active', {'Evan': 'P3'}, '', 'the person Evan follows', ['follows']
    yield 'mixed', {'Neve': 'P2'}, '', 'the person trusted by whoever Neve helps', ['helps', 'trusts']
    yield ('linked', {'Idris': 'P0'}, 'Start with whoever Idris trusts. ',
           'the person helped by the one they follow', ['trusts', 'follows', 'helps'])


def cases():
    for context, reg, lead, subject, rels in contexts():
        start = next(iter(reg.values()))
        gold = (start, rels + ['city'])

        def make(group, wording, body, year=None, twin=None):
            text = lead + body.format(x=subject, y=year)
            assert len(re.findall(r'[^\W_]+|[^\w\s]', text)) <= 80
            return dict(id=f'{context}-{wording}-{year or group}', context=context, kind=group,
                        depth=len(gold[1]), wording=wording, year=year, question=text, registry=reg,
                        gold=gold if group in ('current', 'number') else None, twin=twin)

        for key, (present, past) in {**DATED, **UNDATED}.items():
            now = make('current', key, present)
            yield now
            if key in DATED:
                for y in YEARS:
                    yield make('date', key, past, y, now['id'])
            else:
                yield make('past', key, past, twin=now['id'])
        yield make('number', 'step', f'Step {len(gold[1])}. Where does {{x}} live?')
        yield make('number', 'identifier', 'Question number 2012. Where does {x} live?')


def normal(q, reg):
    names = {w.casefold() for w in reg}
    return tuple('@' if w.casefold() in names else w.casefold() for w in re.findall(r'[^\W_]+', q))


def exposure(rows):
    """Regenerate the selected support streams to verify year and wording overlap."""
    meta = json.loads((ROOT / f'results/fit-{reader15.GATE}.json').read_bytes())
    blocks = examples(meta['seed'], meta['steps'] * meta['batch'])
    inherited = mixed_stream(11, 76800)
    streams = {'1.4': inherited, '1.5': chain.from_iterable(block for block, _ in blocks)}
    years = {}
    search = {normal(r['question'], r['registry']) for r in rows}
    for key, stream in streams.items():
        counts = Counter()
        seen = set()
        for q, reg, _ in stream:
            counts.update(int(w) for w in re.findall(r'\b\d{4}\b', q))
            wording = normal(q, reg)
            if wording in search:
                seen.add(wording)
        years[key] = {str(y): counts[y] for y in YEARS}
        for r in rows:
            r.setdefault('seen_in_gate_stream', {})[key] = normal(r['question'], r['registry']) in seen
    return years


def counts(rows, version):
    stats = Counter(n=len(rows))
    for row in rows:
        d = row['outputs'][version]
        no_plan = d['plan'] is None
        stats['veto'] += d['rejected']
        stats['no_candidate'] += d['candidate'] is None
        stats['no_plan_without_veto'] += no_plan and not d['rejected']
        stats['no_plan'] += no_plan
        stats['correct'] += d['plan'] == row['gold']
        stats['incorrect_plan'] += not no_plan and d['plan'] != row['gold']
        stats['vetoed_exact'] += d['rejected'] and row['gold'] is not None and d['candidate'] == row['gold']
    assert stats['no_plan'] == stats['veto'] + stats['no_plan_without_veto']
    return dict(stats)


def summarize(rows, version):
    by_id = {r['id']: r for r in rows}
    groups = {k: [r for r in rows if r['kind'] == k] for k in ('current', 'number', 'date', 'past')}
    groups['supported'] = groups['current'] + groups['number']
    groups['historical'] = groups['date'] + groups['past']
    groups['unseen_year'] = [r for r in groups['date'] if r['year'] not in (1999, 2018)]
    for k in ['supported', 'historical']:
        groups['new_' + k] = [r for r in groups[k] if not any(r['seen_in_gate_stream'].values())]
    for y in YEARS:
        groups[str(y)] = [r for r in groups['date'] if r['year'] == y]
    for word in [*DATED, *UNDATED, 'step', 'identifier']:
        groups[word] = [r for r in rows if r['wording'] == word and r['kind'] != 'current']
    twins = Counter()
    for r in groups['historical']:
        present = by_id[r['twin']]
        now = present['outputs'][version]
        then = r['outputs'][version]
        exact = now['plan'] == present['gold']
        twins['n'] += 1
        twins['current_exact_and_past_veto'] += exact and then['rejected']
        twins['current_exact_and_past_decline'] += exact and then['plan'] is None
        twins['classifier_separates'] += not now['rejected'] and then['rejected']
    pairs = Counter()
    for r in groups['what']:
        a = r['outputs'][version]
        b = by_id[r['id'].replace('-what-', '-which-')]['outputs'][version]
        pairs['n'] += 1
        pairs['both_veto'] += a['rejected'] and b['rejected']
        pairs['both_decline'] += a['plan'] is None and b['plan'] is None
        pairs['classifier_flip'] += a['rejected'] != b['rejected']
        pairs['plan_flip'] += (a['plan'] is None) != (b['plan'] is None)
    return dict(groups={k: counts(v, version) for k, v in groups.items()},
                contrasts=dict(twins), what_which=dict(pairs))


def main():
    torch.set_num_threads(2)
    rows = list(cases())
    assert len(rows) == len({r['question'] for r in rows}) == len({r['id'] for r in rows}) == 384
    years = exposure(rows)
    assert all(years[k][str(y)] == 0 for k in VERSIONS for y in YEARS[:4])
    items = [(r['question'], r['registry']) for r in rows]
    for version, reader in zip(VERSIONS, [policy14.Reader14(), reader15.Reader15()], strict=True):
        for row, out in zip(rows, reader.details(items, explain=False), strict=True):
            assert out['rejected'] == (out['support'] < reader.threshold)
            assert out['plan'] == (None if out['rejected'] else out['candidate'])
            row.setdefault('outputs', {})[version] = {
                k: out[k] for k in ('candidate', 'support', 'rejected', 'plan')}
    results = {v: summarize(rows, v) for v in VERSIONS}
    heads = [policy14.ORDER, policy14.GATE, 'varied-11', reader15.ROLE, reader15.GATE]
    report = dict(thresholds={'1.4': policy14.THRESHOLD, '1.5': reader15.CUTOFF},
                  weights={k: digest(ROOT / f'weights/{k}.npz') for k in heads},
                  inputs=digest(__file__), support_training_years=years, models=results, rows=rows)
    write(ROOT / 'results/date-probe.json', report)
    print(years)
    for v, data in results.items():
        print(v, data['contrasts'], data['what_which'])
        print({k: (g['n'], g['veto'], g['correct']) for k, g in data['groups'].items()})
    for r in rows:
        if r['id'] in ['lab6-what-2012', 'lab6-which-2012']:
            print(r['id'], [round(r['outputs'][v]['support'], 5) for v in VERSIONS])


if __name__ == '__main__':
    main()
