"""Compare the 1.7 questions with training prompts and prior evaluation inputs."""
from collections import Counter, defaultdict
import gzip
import json
import re

from lnca.io import ROOT, digest, write
from wording17 import gate_stream, role_stream

SEEDS = (11, 23, 47)
STEPS, BATCH = 800, 96
GROUPS = ('now', 'numbered', 'past', 'both')
METHODS = ('exact', 'casefold', 'slot_literal', 'digit_literal', 'slot', 'digit')
WORD = re.compile(r'[^\W_]+')
PANELS = (
    'blind', 'fresh', 'unsupported', 'round2-panel', 'round2-unsupported',
    'v13/panel', 'v13/unsupported', 'v14/challenge-panel', 'v14/challenge-unsupported',
    'v14/replication-panel', 'v14/replication-unsupported', 'v15/panel', 'v15/unsupported',
    'v16/panel',
)


def load(path):
    return json.loads((ROOT / path).read_bytes())


def forms(question, registry):
    """Use the six full-question comparisons from the 1.6 overlap audit."""
    folded = question.casefold()
    names = {name.casefold() for name in registry}
    words = []

    def mask(match):
        word = match[0]
        if word in names:
            words.append('@')
            return '<slot>'
        words.append(word)
        return word

    literal = WORD.sub(mask, folded)
    numbers = WORD.sub(lambda m: '<number>' if m[0].isdecimal() else m[0], literal)
    return (question, folded, literal, numbers, tuple(words),
            tuple('#' if word.isdecimal() else word for word in words))


def challenge():
    index = {m: defaultdict(list) for m in METHODS}
    catalog = {}
    for row in load('challenge/panel.json'):
        for group in GROUPS:
            key = f"{row['id']}/{group}"
            if key in catalog:
                raise ValueError(f'Duplicate question ID {key}')
            catalog[key] = group, len(row['fields'])
            keys = forms(row[group], [row['start']])
            for mode, form in zip(METHODS, keys, strict=True):
                index[mode][form].append(key)
    expected = {(group, depth): 16 for group in GROUPS for depth in range(1, 5)}
    if Counter(catalog.values()) != expected or len(index['exact']) != 256:
        raise ValueError('Expected 16 distinct questions per group and depth')
    return index, catalog


def fit(seed, arm):
    meta = load(f'results/fit-{arm}-{seed}.json')
    if (meta['arm'], meta['seed'], meta['steps']) != (arm, seed, STEPS):
        raise ValueError(f'Unexpected fit schedule for {arm}-{seed}')
    return meta


def roles(seed):
    meta = fit(seed, 'context17')
    counts = Counter()
    for question, registry, fields, _ in role_stream(seed, STEPS * BATCH):
        counts[str(len(fields))] += 1
        yield question, registry
    if meta['batch'] != BATCH or counts.total() != STEPS * BATCH or counts != meta['counts']:
        raise ValueError(f'Unexpected role depth counts for seed {seed}')


def support(seed):
    """Count the shared input stream once. The selector uses one window per decimal."""
    scope, selector = fit(seed, 'scope'), fit(seed, 'selector')
    total = accepted = windows = dates = 0
    for question, registry, ok, year in gate_stream(seed, STEPS * BATCH):
        total += 1
        accepted += ok
        for word in WORD.findall(question):
            if word.isdecimal():
                windows += 1
                dates += word == year
        yield question, registry
    if total != STEPS * BATCH or (total, accepted) != (scope['n'], scope['positive']):
        raise ValueError(f'Unexpected scope counts for seed {seed}')
    if (windows, dates) != (selector['n'], selector['positive']):
        raise ValueError(f'Unexpected selector counts for seed {seed}')


def old_questions():
    with gzip.open(ROOT / 'fixtures/old.jsonl.gz') as f:
        for line in f:
            row = json.loads(line)
            yield row['question'], row['registry']


def archive():
    for name in PANELS:
        path = f'fixtures/{name}.json'
        yield path, ((r['question'], [r['start']]) for r in load(path))
    path = 'fixtures/v16/temporal.json'
    yield path, ((r[group], [r['start']]) for r in load(path) for group in GROUPS[:3])
    yield 'fixtures/old.jsonl.gz', old_questions()

    def probe(version):
        return [(r['question'], r['registry'])
                for r in load(f'fixtures/v{version}/date-probe.json')['rows']]

    rows = probe(15)
    if rows != probe(16):
        raise ValueError('Date probe inputs differ between 1.5 and 1.6')
    yield 'fixtures/v15/date-probe.json', rows


def search(index, rows):
    hits = {m: Counter() for m in METHODS}
    n = 0
    for n, (question, registry) in enumerate(rows, 1):
        for mode, key in zip(METHODS, forms(question, registry), strict=True):
            ids = index[mode].get(key)
            if ids:
                hits[mode].update(ids)
    return dict(rows=n, hits=hits)


def summary(catalog, sources):
    """A prompt matching multiple rows or sources contributes once per comparison."""
    matches = {}
    for mode in METHODS:
        ids = {key for source in sources for key in source['hits'][mode]}
        groups = Counter(catalog[key][0] for key in ids)
        depths = Counter(catalog[key][1] for key in ids)
        matches[mode] = dict(total=len(ids), **{g: groups[g] for g in GROUPS},
                             by_depth=[depths[d] for d in range(1, 5)])
    return dict(rows=sum(source['rows'] for source in sources), matches=matches)


def main():
    index, catalog = challenge()
    training, by_seed = {}, {}
    for seed in SEEDS:
        role = training[f'context17-{seed}'] = search(index, roles(seed))
        gate = training[f'scope+selector-{seed}'] = search(index, support(seed))
        by_seed[str(seed)] = summary(catalog, [role, gate])
    fixtures = {path: search(index, rows) for path, rows in archive()}
    if (fixtures['fixtures/old.jsonl.gz']['rows'] != 3000
            or fixtures['fixtures/v15/date-probe.json']['rows'] != 384
            or fixtures['fixtures/v16/temporal.json']['rows'] != 144
            or sum(row['rows'] for row in fixtures.values()) != 4836):
        raise ValueError('Unexpected archive size')
    sources = {**training, **fixtures}
    inputs = ['challenge/panel.json', 'wording17.py', 'train17.py', 'eval/overlap17.py',
              *fixtures, 'fixtures/v16/date-probe.json']
    inputs.extend(f'results/fit-{arm}-{seed}.json' for seed in SEEDS
                  for arm in ('context17', 'scope', 'selector'))
    report = dict(
        input_sha256={path: digest(ROOT / path) for path in inputs},
        challenge=Counter(group for group, _ in catalog.values()),
        distinct_keys={mode: len(index[mode]) for mode in METHODS},
        by_seed=by_seed,
        training=summary(catalog, training.values()),
        fixtures=summary(catalog, fixtures.values()),
        combined=summary(catalog, sources.values()),
        sources=sources,
    )
    write(ROOT / 'results/overlap17.json', report)
    for name in ('training', 'fixtures', 'combined'):
        block = report[name]
        print(name, block['rows'], {k: v['total'] for k, v in block['matches'].items()})


if __name__ == '__main__':
    main()
