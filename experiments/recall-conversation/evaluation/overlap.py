"""Check anonymised surface-form reuse in the answerable questions after scoring."""
from pathlib import Path
import argparse
import json
import random
import re
import runpy
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'model'))
from corpus import generate, tokenize


def read(path):
    return json.loads((ROOT / path).read_text(encoding='utf8'))


def partitions():
    # Replicate the split used to train the released planner without importing PyTorch.
    with (ROOT.parent / 'model/weights.mjs').open(encoding='utf8') as file:
        cfg = json.loads(next(line for line in file if line.startswith('export const config = '))
                         .strip().removeprefix('export const config = ').removesuffix(';'))
    train = generate(cfg['seed'])
    selection = random.Random(998)
    validation = set()
    for family, size in zip(('read', 'write', 'limit', 'negative'), (512, 64, 96, 96)):
        group = [k for k, (_, f) in train.items() if f == family and (f != 'write' or len(k) > 5)]
        for k in selection.sample(group, size):
            validation.add(k)
            del train[k]
    assert len(train) == cfg['examples']
    return set(train), validation


def prompt(q):
    # Match the wrapper's expansion of question contractions and name masking.
    text = q['input'].replace('’', "'").replace('‘', "'").rstrip('.?!')
    text = re.sub(r"\b(what|where|who)'s ", r"\1 is ", text, flags=re.I)
    subject = q['steps'][0][0]
    assert text.count(subject) == 1
    return tuple(tokenize(text.replace(subject, '$')))


def old_prompts():
    # Optional provenance check against a sibling checkout with its training dependencies.
    module = runpy.run_path(str(ROOT.parent.parent / 'recall-reasoner/model/train.py'))
    return {tuple(module['tokenize'](q['question']))
            for test in (False, True) for q in module['examples'](test)}


def measure(check_old):
    train, dev = partitions()
    old, new = read('baseline.json'), read('results.json')
    assert new['signature'] == old['signature']
    known = {prompt(q) for q in new['development']['rows'] if not q.get('control')}
    rows = []
    for a, b in zip(old['audit']['rows'], new['audit']['rows'], strict=True):
        if b.get('control'):
            continue
        assert a['input'] == b['input']
        p = prompt(b)
        rows.append(dict(question=b['input'], prompt=' '.join(p), training=p in train,
                         validation=p in dev, previousStudy=p in known, depth=len(b['steps']),
                         baselinePass=a['success'], passNow=b['success']))
    assert len({r['prompt'] for r in rows}) == len(rows) == 100
    def summary(items):
        return dict(total=len(items), priorExact=sum(r['baselinePass'] for r in items),
                    currentExact=sum(r['passNow'] for r in items))
    novel = [r for r in rows if not (r['training'] or r['validation'] or r['previousStudy'])]
    if check_old:
        previous = old_prompts()
        matches = sorted(r['prompt'] for r in rows if tuple(r['prompt'].split()) in previous)
    else:
        matches = read('overlap.json')['priorModelPrompts']
    fresh = [r for r in novel if r['prompt'] not in matches]
    counts = dict(all=summary(rows), training=summary([r for r in rows if r['training']]),
                  validation=summary([r for r in rows if r['validation']]),
                  previousStudy=summary([r for r in rows if r['previousStudy']]),
                  outsideTraining=summary([r for r in rows if not r['training']]),
                  outsideAll=summary(novel),
                  outsideShared=summary([r for r in novel if r['depth'] <= 3]),
                  outsideLong=summary([r for r in novel if r['depth'] > 3]),
                  outsideBothModels=summary(fresh),
                  outsideBothShared=summary([r for r in fresh if r['depth'] <= 3]),
                  outsideBothLong=summary([r for r in fresh if r['depth'] > 3]))
    print(json.dumps(counts, indent=2))
    return dict(signature=new['signature'], trainSize=len(train), validationSize=len(dev),
                counts=counts, priorModelPrompts=matches, rows=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--check-old', action='store_true')
    args = parser.parse_args()
    report = measure(args.check_old or args.write)
    if args.write:
        (ROOT / 'overlap.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf8', newline='\n')
    elif read('overlap.json') != report:
        raise ValueError('Saved overlap report differs')
