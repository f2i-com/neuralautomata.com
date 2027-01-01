"""Length, wording and verb-order checks with real cellular reads at each step."""
from collections import Counter, defaultdict
import gzip
import hashlib
import json
import random

import torch

from flex import Expanded
from lnca.io import ROOT, digest, write
from . import lengths as length
from . import stress

OFFSET = 590000
VOICE_SEED = 1336911
LIMIT = 64
OLD = '1.6'
NEW = '1.7'


def nested(name, edges, passive):
    """Return the phrase and the actual order in which the verbs are printed."""
    surface = []
    for f, before in zip(edges, passive, strict=True):
        if before:
            name = f'the person {stress.PAST[f]} by {name}'
            surface.insert(0, f)
        else:
            name = f'the person {name} {f}'
            surface.append(f)
    return name, surface


def fresh(name, fields, rng):
    edges = fields[:-1]
    masks = [bool(rng.randrange(2)) for _ in edges]
    if len(set(masks)) == 1:
        masks[rng.randrange(len(edges))] = not masks[0]
    for style, voice in [('deep_passive', [True]*len(edges)), ('deep_mixed', masks)]:
        noun, surface = nested(name,edges,voice)
        yield style, f'Find {noun}. Where does that person live?', surface+['city']
    # Retain the same facts and voice choices, but restart each short phrase
    # from the name returned by its predecessor.
    sentences, surface = [], []
    pos = 0
    while pos < len(edges):
        end = pos + rng.randint(2,5)
        noun, words = nested(name if not pos else 'that person', edges[pos:end], masks[pos:end])
        sentences.append(f'Find {noun}.')
        surface.extend(words)
        pos = end
    yield 'mixed_steps', ' '.join(sentences+['Where does that person live?']), surface+['city']


def panel(depth, width, extra):
    for i in range(length.N):
        case = length.trial(depth, i+(OFFSET if extra else 0), width)
        reg, texts, fields, first, *_ = case
        name = next(k for k,v in reg.items() if v == first[0])
        if extra:
            rng = random.Random(VOICE_SEED + 1000*depth + i)
            entries = [(s,t,surf,False) for s,t,surf in fresh(name,fields,rng)]
        else:
            entries = [(s,t,fields,False) for s,t in zip(length.STYLES,texts,strict=True)]
            if width == stress.WIDTH:
                rng = random.Random(stress.SEED + 1000*depth + i)
                prompts, changes, surface = stress.prompts(name,fields,rng)
                entries += [(style,prompts[style],surface if style=='nested_passive' else fields,
                             bool(changes and style in ('quoted','neutral','variants')))
                            for style in stress.STYLES]
        yield case, entries


def metrics(plan, gold, surface, paths):
    n = len(gold[1])
    m = len(plan[1]) if plan else None
    score = Counter(n=1, exact=int(plan==gold), same_length=int(m==n),
                    shorter=int(m is not None and m<n), longer=int(m is not None and m>n),
                    rejected=int(plan is None), wrong_at_right_length=int(m==n and plan!=gold),
                    surface_order=int(plan==(gold[0],surface)))
    score['permutation_only'] = int(plan is not None and plan!=gold and plan[0]==gold[0]
                                    and plan[1][-1]==gold[1][-1]
                                    and sorted(plan[1][:-1])==sorted(gold[1][:-1]))
    exact_paths = exact_answers = True
    for scene, expected, actual in paths:
        exact = actual == expected
        answer = bool(actual) and actual[-1][-1] == expected[-1][-1]
        score['path_'+scene] += int(exact)
        score['answer_'+scene] += int(answer)
        exact_paths &= exact
        exact_answers &= answer
    score['all_paths'] = int(exact_paths)
    score['all_answers'] = int(exact_answers)
    return score


def evaluate(previous, reader, depth, width, extra, examples, readers):
    cases = list(panel(depth,width,extra))
    items = [(text,c[0]) for c,entries in cases for _,text,_,_ in entries]
    # Pass the same questions and registries. No event, style or depth labels.
    prior = previous.details(items,limit=LIMIT,explain=False)
    alternates={k:iter(m.infer(items,limit=LIMIT)) for k,m in readers.items()}
    current = reader.details(items,limit=LIMIT,explain=False)
    counters = defaultdict(lambda:defaultdict(Counter))
    for i,(case,entries) in enumerate(cases):
        _, _, fields, first, *_ = case
        gold = first[0],fields
        questions = []
        for style,text,surface,changed in entries:
            result=next(current)
            new,tags=result['plan'],result['tags']
            original=next(prior)
            old=original['plan']
            counters[style][OLD]['cycles']+=int(original['cycles']>0)
            counters[style][OLD]['veto']+=int(original['rejected'])
            plans = {OLD:old, NEW:new, 'ungated':result['candidate']}
            for k,other in alternates.items():plans[k]=next(other)[0]
            reverse = first[0], list(reversed(surface[:-1]))+['city']
            if new:
                links = [t['emit'] for t in tags if t['role'] in ('prefix','link')]
                assert sorted(links)==sorted(new[1][:-1])
                plans['flat'] = new[0], links+new[1][-1:]
                plans['reverse_flat'] = new[0], list(reversed(links))+new[1][-1:]
            else:
                plans.update(flat=None,reverse_flat=None)
            groups = [style]
            counters[style][NEW]['cycles']+=int(result['cycles']>0)
            counters[style][NEW]['veto']+=int(result['rejected'])
            if changed:
                groups.append(style+'_changed')
            if extra or style=='nested_passive':
                # These two privileged controls receive the correctly identified
                # start and every relevant verb, in the order printed.
                plans.update(surface=(first[0],surface),reverse=reverse)
                if fields != surface:
                    groups.append(style+'_reordered')
                    if fields != reverse[1]:
                        groups.append(style+'_neither')
            questions.append((style,text,surface,groups,plans,{key:[] for key in plans}))
        # This generator mutates its grid between yields. Read every plan on
        # the live grid before applying the next edit.
        for scene,(grid,expected) in zip(length.SCENES,length.worlds(width,*case[2:]),strict=True):
            assert grid.trace(gold)==expected
            for *_,plans,paths in questions:
                for key,plan in plans.items():
                    paths[key].append((scene,expected,grid.trace(plan)))
        for style,text,surface,groups,plans,paths in questions:
            for key,plan in plans.items():
                score = metrics(plan,gold,surface,paths[key])
                for group in groups:
                    counters[group][key].update(score)
            # One illustrative successful or failed trace per style and depth.
            tag = f'{width}/{depth}/{style}'
            if tag not in examples or (plans[NEW]!=gold and examples[tag]['correct']):
                examples[tag] = dict(index=i,question=text,correct=plans[NEW]==gold,
                                     expected=gold, plans=plans, traces=paths[NEW])
    assert next(current,None) is None and next(prior,None) is None
    return dict(reads=depth,width=width,fresh=extra,counts=counters)


def verify_old(rows, archive):
    for row,original in zip(rows,archive['rows'],strict=True):
        for k in ('reads','width','fresh'):assert row[k]==original[k]
        for group,methods in row['counts'].items():
            assert methods[OLD]==original['counts'][group][OLD],(row['reads'],group)


def inputs():
    from syntax13 import DEFAULT
    files = [f'weights/{DEFAULT}.npz','eval/audit.py','fixtures/old-lengths.json','fixtures/old-stress.json',
             'eval/stress.py','eval/lengths.py','syntax13.py','weights/cells.json',
             'weights/extended-11.npz',f'expanded/{length.MODEL}.npz']
    files+=['fixtures/v16/audit.json','policy14.py','net14.py','reader15.py','roles15.py','weights/countsNoise-11.npz','weights/mixed-11.npz','weights/context-11.npz','weights/pair-11.npz','reader16.py','gate16.py','weights/masked-11.npz','weights/context16-11.npz','reader17.py','train17.py','weights/context17-11.npz','weights/scope-11.npz','weights/selector-11.npz']
    sums = {file:digest(ROOT/file) for file in files}
    first = (ROOT/'viewer/weights.js').read_bytes().splitlines()[0]
    sums['decoder_export_first_line'] = hashlib.sha256(first).hexdigest()
    return sums


def main():
    from syntax13 import Reader13
    if not __debug__:
        raise RuntimeError('Run with assertions enabled')
    torch.set_num_threads(2)
    before = inputs()
    archives=json.loads((ROOT/'fixtures/v16/audit.json').read_bytes())
    check=length.parity()
    from reader16 import Reader16
    from reader17 import Reader17
    previous=Reader16()
    reader=Reader17(features=previous.features)
    readers={}
    rows,examples = [],{}
    totals = defaultdict(lambda:defaultdict(Counter))
    for width,extra in [(64,False),(128,False),(128,True)]:
        for depth in length.DEPTHS:
            result = evaluate(previous,reader,depth,width,extra,examples,readers)
            rows.append(result)
            for group,methods in result['counts'].items():
                for key,score in methods.items():
                    totals[group][key].update(score)
            print(width,depth,{g:x[NEW]['all_paths'] for g,x in result['counts'].items()},flush=True)
    verify_old(rows,archives)
    assert totals['nested_passive_reordered'][OLD]['n']==452
    assert totals['variants_changed'][OLD]['n']==372
    assert inputs()==before
    data = dict(sha256=before, parity_checks=check, history_verified=True, limit=LIMIT,
                trials=length.N, new_trial_offset=OFFSET, voice_seed=VOICE_SEED,
                totals=totals, rows=rows)
    write(ROOT/'results/audit.json',data)
    raw = json.dumps(examples,ensure_ascii=False,separators=(',',':')).encode()
    (ROOT/'results/audit-examples.json.gz').write_bytes(gzip.compress(raw,mtime=0))


if __name__ == '__main__':
    main()
