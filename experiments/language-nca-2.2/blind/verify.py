"""Validate this panel without importing any model or reading outputs."""
import json
import unicodedata
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent


def validate():
    if not __debug__:
        raise RuntimeError('Use Python with assertions enabled.')
    locked = json.loads((HERE / 'sealed.json').read_bytes())
    for fn, expected in locked.items():
        assert sha256((HERE / fn).read_bytes()).hexdigest() == expected, fn
    import build
    result = []
    for name, records in [('panel', build.panel), ('designs', build.designs)]:
        blob = (HERE / (name + '.json')).read_bytes()
        assert build.encode(records) == blob, name
        assert blob.decode('utf8') == unicodedata.normalize('NFC', blob.decode('utf8'))
        result.append(json.loads(blob))
    panel, designs = result
    assert len(panel) == len({d['id'] for d in panel}) == len({d['text'] for d in panel}) == 60
    groups = defaultdict(list)
    actions, proof_lengths, categories = Counter(), Counter(), Counter()
    for doc in panel:
        groups[doc['family']].append(doc)
        assert set(doc) == {'id', 'family', 'text', 'turns'}
        assert len(doc['turns']) == 5
        text = doc['text']
        assert text.endswith('.') and text.count('.') == len(text.split('. '))
        sents = text[:-1].split('. ')
        for turn in doc['turns']:
            assert set(turn) == {'question', 'action', 'values', 'sentences', 'category'}
            assert turn['question'].endswith('?')
            assert turn['action'] in ('ANSWER', 'UNKNOWN')
            values, proof = turn['values'], turn['sentences']
            assert bool(values) == bool(proof) == (turn['action'] == 'ANSWER')
            assert len(set(values)) == len(values)
            assert proof == sorted(set(proof))
            assert all(1 <= n <= len(sents) for n in proof)
            assert all(type(v) is str and v and any(v in sents[i-1] for i in proof) for v in values), (doc['id'], turn)
            actions[turn['action']] += 1
            proof_lengths[len(proof)] += 1
            categories[turn['category']] += 1
    assert len(groups) == len(designs) == len({g['family'] for g in designs}) == 20
    same, changed = 0, 0
    for design in designs:
        docs = groups[design['family']]
        assert len(docs) == len(set(design['conditions'])) == 3
        by_sentence = [d['text'][:-1].split('. ') for d in docs]
        assert len({len(s) for s in by_sentence}) == 1
        located = [i for i,s in enumerate(zip(*by_sentence),1) if len(set(s)) > 1]
        assert located == [design['editedSentence']]
        i = located[0]
        assert len({s[i-1] for s in by_sentence}) == 3
        affected, stable = 0, 0
        for trio in zip(*[d['turns'] for d in docs]):
            assert len({(q['question'], q['category']) for q in trio}) == 1
            if len({tuple(q['values']) for q in trio}) == 1:
                stable += 1
            else:
                affected += 1
                assert any(i in q['sentences'] for q in trio)
            for q in trio[1:]:
                if q['values'] == trio[0]['values']:
                    same += 1
                else:
                    changed += 1
        assert affected and stable, design['family']
    print('Passages', len(panel), 'families', len(groups), 'turns', sum(actions.values()))
    print('Actions', dict(actions), 'proof lengths', dict(proof_lengths))
    print('Categories', dict(sorted(categories.items())))
    print('Paired variants vs first member, unchanged', same, 'changed', changed)
    print('SHA-256', locked['panel.json'])


if __name__ == '__main__':
    validate()
