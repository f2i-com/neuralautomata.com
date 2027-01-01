"""Audit the frozen challenge against the exact 1.6 training streams and older prompts."""
from collections import Counter, defaultdict
import json
import re

from lnca.io import ROOT, digest, write
from wording16 import gate_stream, role_stream
from .archive_worlds import worlds
from .date_probe import cases as date_cases


WORD = re.compile(r'[^\W_]+')
METHODS = ('exact', 'casefold', 'slot_literal', 'digit_literal', 'slot', 'digit')
GROUPS = ('panel', 'now', 'numbered', 'past')
PANELS = (
    'blind', 'fresh', 'unsupported', 'round2-panel', 'round2-unsupported',
    'v13/panel', 'v13/unsupported', 'v14/challenge-panel', 'v14/challenge-unsupported',
    'v14/replication-panel', 'v14/replication-unsupported', 'v15/panel', 'v15/unsupported',
)


def load(path):
    return json.loads((ROOT / path).read_bytes())


def forms(question, registry):
    """Mask complete registered tokens. Only the final two keys discard punctuation."""
    folded = question.casefold()
    names = {name.casefold() for name in registry}
    words = []

    def mask(match):
        word = match[0]
        words.append('@' if word in names else word)
        return '<slot>' if word in names else word

    literal = WORD.sub(mask, folded)
    numbers = WORD.sub(lambda m: '<number>' if m[0].isdecimal() else m[0], literal)
    return (question, folded, literal, numbers, tuple(words),
            tuple('#' if w.isdecimal() else w for w in words))


def challenge():
    for row in load('challenge/panel.json'):
        yield row['id'], 'panel', row['question'], row
    for row in load('challenge/temporal.json'):
        for group in GROUPS[1:]:
            yield f"{row['id']}/{group}", group, row[group], row


def training(seed, arm):
    """Replay generator consumption in train16.train, roles15.prepare and gate16.prepare."""
    def fit(key):
        meta = load(f'results/fit-{key}-{seed}.json')
        if (meta['arm'], meta['seed'], meta['steps'], meta['batch']) != (key, seed, 700, 96):
            raise ValueError(f'Unexpected training schedule for {key}-{seed}')
        return meta

    meta = fit(arm)
    n = meta['steps'] * meta['batch']
    if arm == 'context16':
        counts = Counter()
        for text, reg, fields, _ in role_stream(seed, n):
            counts[str(len(fields))] += 1
            yield text, reg
        if counts != meta['counts'] or counts.total() != n:
            raise ValueError(f'Role counts disagree for seed {seed}')
    else:
        # The two gate arms consume the same prepared block tensor.
        raw = fit('raw')
        positive = quartets = total = 0
        for block, matched in gate_stream(seed, n):
            quartets += matched
            for text, reg, ok in block:
                positive += ok
                total += 1
                yield text, reg
        counts = dict(positive=positive, negative=total - positive, quartets=quartets)
        if total != n or any(meta[k] != v or raw[k] != v for k, v in counts.items()):
            raise ValueError(f'Gate counts disagree for seed {seed}')


def archive():
    for key in PANELS:
        path = f'fixtures/{key}.json'
        yield path, ((row['question'], [row['start']]) for row in load(path))
    # Regenerate only the inputs of archives that also contain predictions.
    yield 'fixtures/old.jsonl.gz', ((w['q'][1], w['q'][2]) for w in worlds('test'))
    yield 'fixtures/v15/date-probe.json', ((r['question'], r['registry']) for r in date_cases())


def search(index, rows):
    matches = {m: Counter() for m in METHODS}
    n = 0
    for text, reg in rows:
        n += 1
        for mode, key in zip(METHODS, forms(text, reg), strict=True):
            ids = index[mode].get(key)
            if ids:
                matches[mode].update(ids)
    return dict(rows=n, hits=matches)


def summary(catalog, sources):
    result = {}
    for method in METHODS:
        ids = {key for source in sources for key in source['hits'][method]}
        counts = Counter(catalog[k]['group'] for k in ids)
        depths = Counter(catalog[k]['depth'] for k in ids)
        result[method] = dict(total=len(ids), **{g: counts[g] for g in GROUPS},
                              by_depth=[depths[d] for d in range(1, 7)],
                              reordered=sum(catalog[k]['reordered'] for k in ids))
    return dict(rows=sum(s['rows'] for s in sources), matches=result)


def main():
    freeze = load('freeze.json')
    for path, sha in freeze.items():
        if path.endswith('.py') or path == 'protocol.json' or path.startswith(
                ('results/fit-', 'challenge/', 'fixtures/')):
            if digest(ROOT / path) != sha:
                raise ValueError(f'Input changed since freeze: {path}')
    protocol = load('protocol.json')
    index = {m: defaultdict(list) for m in METHODS}
    catalog = {}
    for key, group, text, row in challenge():
        if key in catalog:
            raise ValueError(f'Duplicate challenge key: {key}')
        catalog[key] = dict(group=group, depth=len(row['fields']), reordered=row.get('category') == 'reorder')
        for method, form in zip(METHODS, forms(text, [row['start']]), strict=True):
            index[method][form].append(key)
    groups = Counter(v['group'] for v in catalog.values())
    if groups != dict(panel=120, now=48, numbered=48, past=48):
        raise ValueError('Unexpected challenge counts')

    train = {}
    seeds = {}
    for seed in protocol['seeds']:
        role = train[f'context16-{seed}'] = search(index, training(seed, 'context16'))
        gate = train[f'masked+raw-{seed}'] = search(index, training(seed, 'masked'))
        seeds[str(seed)] = summary(catalog, [role, gate])
    prior = {key: search(index, rows) for key, rows in archive()}
    if prior['fixtures/old.jsonl.gz']['rows'] != 3000 or prior['fixtures/v15/date-probe.json']['rows'] != 384:
        raise ValueError('Unexpected replay size')
    report = dict(
        freeze_sha256=digest(ROOT / 'freeze.json'),
        challenge=groups,
        distinct_keys={m: len(index[m]) for m in METHODS},
        by_seed=seeds,
        training=summary(catalog, train.values()),
        fixtures=summary(catalog, prior.values()),
        combined=summary(catalog, [*train.values(), *prior.values()]),
        sources={**train, **prior},
    )
    write(ROOT / 'results/overlap.json', report)
    for name in ('training', 'fixtures', 'combined'):
        block = report[name]
        print(name, block['rows'], {k: v['total'] for k, v in block['matches'].items()})


if __name__ == '__main__':
    main()
