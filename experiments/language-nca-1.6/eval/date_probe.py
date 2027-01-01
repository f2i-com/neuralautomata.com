"""Replay the 1.5 city/date contrasts with both versions and a raw-number control."""
import json
import re
from collections import Counter
from itertools import chain

import torch

import policy14
import reader15
import reader16
from contrast import examples
from tasks14 import mixed_stream
from wording16 import gate_stream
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
FIXTURE = ROOT / 'fixtures/v15/date-probe.json'
RAW = 'raw-11'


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


def number_blind(words):
    return tuple('#' if word.isdecimal() else word for word in words)


def exposure(rows):
    """Regenerate the selected support streams to verify year and wording overlap."""
    meta = json.loads((ROOT / f'fixtures/v15/fit-{reader15.GATE}.json').read_bytes())
    blocks = examples(meta['seed'], meta['steps'] * meta['batch'])
    inherited = mixed_stream(11, 76800)
    masked, raw = [json.loads((ROOT / f'results/fit-{key}.json').read_bytes()) for key in (reader16.GATE, RAW)]
    assert all(masked[k] == raw[k] for k in ('seed', 'steps', 'batch', 'quartets', 'positive', 'negative'))
    added = gate_stream(masked['seed'], masked['steps'] * masked['batch'])
    streams = {'1.4': inherited, '1.5': chain.from_iterable(block for block, _ in blocks),
               '1.6': chain.from_iterable(block for block, _ in added)}
    years = {}
    search = {normal(r['question'], r['registry']) for r in rows}
    blind_search = {number_blind(words) for words in search}
    for key, stream in streams.items():
        counts = Counter()
        seen = set()
        blind_seen = set()
        for q, reg, _ in stream:
            counts.update(int(w) for w in re.findall(r'\b\d{4}\b', q))
            wording = normal(q, reg)
            if wording in search:
                seen.add(wording)
            masked_words = number_blind(wording)
            if masked_words in blind_search:
                blind_seen.add(masked_words)
        years[key] = {str(y): counts[y] for y in sorted(set(YEARS) | set(counts))}
        for r in rows:
            words = normal(r['question'], r['registry'])
            r.setdefault('seen_in_gate_stream', {})[key] = words in seen
            r.setdefault('seen_ignoring_numbers', {})[key] = number_blind(words) in blind_seen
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


def summarize(rows, version, years):
    by_id = {r['id']: r for r in rows}
    groups = {k: [r for r in rows if r['kind'] == k] for k in ('current', 'number', 'date', 'past')}
    groups['supported'] = groups['current'] + groups['number']
    groups['historical'] = groups['date'] + groups['past']
    groups['unseen_year'] = [r for r in groups['date']
                            if not any(stream[str(r['year'])] for stream in years.values())]
    for k in ['supported', 'historical']:
        groups['new_' + k] = [r for r in groups[k] if not any(r['seen_in_gate_stream'].values())]
        groups['new_ignoring_numbers_' + k] = [r for r in groups[k] if not any(r['seen_ignoring_numbers'].values())]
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
    suffix = [r['outputs'][version]['support'] for r in groups['suffix']]
    return dict(groups={k: counts(v, version) for k, v in groups.items()},
                suffix_scores=dict(minimum=min(suffix), maximum=max(suffix)),
                contrasts=dict(twins), what_which=dict(pairs))


def main():
    torch.set_num_threads(2)
    rows = list(cases())
    assert len(rows) == len({r['question'] for r in rows}) == len({r['id'] for r in rows}) == 384
    previous = json.loads(FIXTURE.read_bytes())
    for row, old in zip(rows, previous['rows'], strict=True):
        assert json.loads(json.dumps(row)) == {k: old[k] for k in row}, row['id']
    years = exposure(rows)
    for key, counts_ in previous['support_training_years'].items():
        assert all(years[key][y] == n for y, n in counts_.items())
    items = [(r['question'], r['registry']) for r in rows]
    readers = {'1.5': reader15.Reader15(), '1.6': reader16.Reader16(),
               '1.6-raw': reader16.Reader16(gate=RAW)}
    for version, reader in readers.items():
        for row, out in zip(rows, reader.details(items, explain=False), strict=True):
            assert out['rejected'] == (out['support'] < reader.threshold)
            assert out['plan'] == (None if out['rejected'] else out['candidate'])
            row.setdefault('outputs', {})[version] = {
                k: out[k] for k in ('candidate', 'support', 'rejected', 'plan')}
    # Compare discrete outputs. Scores can differ slightly between PyTorch builds.
    deltas = []
    for row, old in zip(rows, previous['rows'], strict=True):
        outputs = row['outputs']
        now, then = outputs['1.5'], old['outputs']['1.5']
        for field in ('candidate', 'plan', 'rejected'):
            assert json.loads(json.dumps(now[field])) == then[field], row['id']
        deltas.append(abs(now['support'] - then['support']))
        assert outputs['1.6']['candidate'] == outputs['1.6-raw']['candidate']
    results = {v: summarize(rows, v, years) for v in readers}
    heads = [*previous['weights'], reader16.ROLE, reader16.GATE, RAW]
    weights = {k: digest(ROOT / f'weights/{k}.npz') for k in heads}
    assert previous['weights'].items() <= weights.items()
    report = dict(thresholds={v: r.threshold for v, r in readers.items()}, weights=weights,
                  replay=dict(source=digest(FIXTURE), matched=len(rows), max_score_delta=max(deltas)),
                  inputs=digest(__file__), support_training_years=years, models=results, rows=rows)
    write(ROOT / 'results/date-probe.json', report)
    print({v: {y: stream[str(y)] for y in YEARS} for v, stream in years.items()})
    for v, data in results.items():
        print(v, data['contrasts'], data['what_which'])
        print({k: (g['n'], g['veto'], g['correct']) for k, g in data['groups'].items()})
    for r in rows:
        if r['id'] in ['lab6-suffix-2012', 'lab6-suffix-current', 'lab6-identifier-number']:
            print(r['id'], [round(r['outputs'][v]['support'], 5) for v in readers])


if __name__ == '__main__':
    main()
