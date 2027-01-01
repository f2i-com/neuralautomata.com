"""Development replay for the 1.8 panel and the harder 24 hand-authored pairs.

Run from the experiment directory with python -B -X utf8 -m eval.regression19.
All substitutions, expected actions and 1.8 outputs must match the archived traces.
No XDB changes occur. This measures automatic decisions before user review.
"""
from collections import Counter, defaultdict
import hashlib
import json
import random

import torch

from lnca.io import ROOT, write
from lnca.planner import EDGES
from lnca.tokens import GROUPS, PERSON, SOURCE
from writer18 import Writer18
from .stress18 import PAIRS, REG
from .worlds import NAMES

# Ordered (text, registry, source, year, expected) rows and predicted actions,
# projected from 1.8 results/traces18.jsonl.gz and results/stress18.json.
ARCHIVE = {
    'panel': ('ef1d06c7bed3213216159b08e65d46352fcef460526397ba9ddb9904fde49148',
              'e6cfb807b1628d1816b6301b967e86af3b41c9d2c34effc9119abe685f1d2a13'),
    'stress': ('0b80759ad07e152c8b410345f6110def93df7794ba3224a2569a5f28da460a10',
               '8b1525704d28628a753d4154579ddc54b088209827d09ceef7cce386923c8387'),
}


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def panel():
    """Original seed and draw order, including the two swapped subjects per block."""
    rng = random.Random(1812401)
    for template in json.loads((ROOT / 'challenge/panel.json').read_bytes()):
        field = template['field']
        for source in SOURCE:
            registry = dict(zip(rng.sample(NAMES, 12), rng.sample(PERSON, 12)))
            a, b, c, d = list(registry)[:4]
            values = (b, a, c, d) if field in EDGES else rng.sample(GROUPS[field], 4)
            for side, subject in enumerate([a, b]):
                old, new = values[side], values[side + 2]
                items = []
                for kind, value, year in [('positive', old, 2010), ('withhold', new, 2015),
                                          ('positive', new, 2020), ('withhold', old, 2023)]:
                    text = template[kind].format(p=subject, v=value, article='an' if value == 'artist' else 'a')
                    target = ['WRITE', source, registry[subject], field, registry.get(value, value)]
                    items.append((text, registry, source, year, target if kind == 'positive' else None))
                yield template['id'], field, items


def stress():
    for i, (field, actor, value, clear, weak) in enumerate(PAIRS):
        source = f'S{i % 4}'
        target = ['WRITE', source, REG[actor], field, REG.get(value, value)]
        yield str(i + 1), field, [(clear, REG, source, 2024, target), (weak, REG, source, 2024, None)]


def get_actions(model, rows):
    decisions = model.details([row[:4] for row in rows])
    assert len(decisions) == len(rows)
    assert all(d['approved'] == (d['action'] is not None) for d in decisions)
    return [d['action'] for d in decisions]


def tally(trials, actions):
    fields = defaultdict(Counter)
    frames = defaultdict(Counter)
    offset = 0
    for index, field, items in trials:
        predicted = actions[offset:offset + len(items)]
        offset += len(items)
        # In the panel the same value appears at positions 0 and 3 (old)
        # or positions 2 and 1 (new). The stress set has one pair per trial.
        for i in range(0, len(items), 2):
            j = len(items) - 1 - i
            assert items[j][-1] is None and items[i][-1] is not None
            correct = predicted[i] == items[i][-1]
            held = predicted[i] is None
            unwanted = predicted[j] is not None
            count = dict(pairs=1, correct=int(correct), held=int(held),
                         wrong=int(not correct and not held), unwanted=int(unwanted),
                         both=int(correct and not unwanted))
            fields[field].update(count)
            frames[index].update(count)
    assert offset == len(actions)
    total = Counter()
    for counts in fields.values():
        total.update(counts)
    total['perfect_frames'] = sum(c['pairs'] == c['both'] for c in frames.values())
    total['frames'] = len(frames)
    return dict(totals=total, by_field=fields, by_template=frames, actions_sha256=fingerprint(actions))


def replay():
    from writer19 import Writer19
    torch.set_num_threads(2)
    old, new = Writer18(), Writer19()
    report = {'purpose': 'Development replay on 1.8 wording known during 1.9 development. No user review or XDB writes.'}
    for key, generate in [('panel', panel), ('stress', stress)]:
        trials = list(generate())
        rows = [x for _, _, items in trials for x in items]
        inputs = fingerprint(rows)
        assert inputs == ARCHIVE[key][0], 'Changed input sequence for ' + key
        previous = get_actions(old, rows)
        assert fingerprint(previous) == ARCHIVE[key][1], '1.8 action mismatch for ' + key
        candidate = get_actions(new, rows)
        report[key] = {'inputs_sha256': inputs, 'archive_match': True,
                       '1.8': tally(trials, previous), '1.9': tally(trials, candidate)}
    return report


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Keep assertions enabled')
    result = replay()
    write(ROOT / 'results/regression19.json', result)
    for group in ('panel', 'stress'):
        for version in ('1.8', '1.9'):
            print(group, version, dict(result[group][version]['totals']))
