"""Check final prompt IDs against the adaptation splits without exposing training text."""
import argparse
from array import array
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import sys
import unicodedata
from tokenizers import Tokenizer

VERSION = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(VERSION))
from train import examples, RELEASE, digest


def encode(ids):
    blob = array('H', ids)
    if sys.byteorder != 'little':
        blob.byteswap()
    return hashlib.sha256(blob.tobytes()).digest()


def signatures(tokenizer, prompts):
    for i in range(0, len(prompts), 1024):
        batch = prompts[i:i+1024]
        # Include the role markers. Ignoring them would conflate memories, user
        # claims, previous replies and the final message to be answered.
        for ids, text in zip(batch, tokenizer.decode_batch(batch, skip_special_tokens=False)):
            folded = unicodedata.normalize('NFKC', text.casefold()).replace('’', '').replace("'", '')
            canonical = ' '.join(re.findall(r'<(?:user|assistant|end|document|pad)>|\w+', folded))
            yield encode(ids), hashlib.sha256(canonical.encode()).digest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--baseline', required=True, type=Path)
    ap.add_argument('--out', required=True, type=Path)
    ap.add_argument('--writer', type=Path, default=VERSION)
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    baseline = args.baseline
    manifest = json.loads((baseline / 'manifest.json').read_text())
    writer = json.loads((args.writer / 'writer.json').read_text())
    if digest(args.writer / 'recall.bin') != writer['sha256']:
        raise ValueError('Do not audit stale writer metadata.')
    if manifest['hashes']['model'] != writer['recipe']['base']:
        raise ValueError('Unexpected baseline.')
    for fn, expected in writer['recipe']['source'].items():
        if digest(VERSION / fn) != expected:
            raise ValueError('Restore the training source for this writer.')
    train, dev, meta = examples(args.out, False)
    if meta != writer['recipe']['data']:
        raise ValueError('Failed to reproduce the adaptation splits.')
    if 'refinement' in writer:
        from refine import extra
        spec = writer['refinement']
        if spec['source'] != digest(VERSION / 'refine.py'):
            raise ValueError('Restore the refinement recipe for this writer.')
        extra_rows = extra()
        h = hashlib.sha256()
        for kind, x, y in extra_rows:
            h.update(array('H', x+y).tobytes())
        if spec['data'] != h.hexdigest() or spec['rows'] != len(extra_rows):
            raise ValueError('Failed to reproduce the refinement examples.')
        train.extend((x,y) for _, x, y in extra_rows)
        meta = dict(meta, refinement=spec['data'], additional=len(extra_rows))
        del extra_rows
    tokenizer = Tokenizer.from_file(str(RELEASE / 'tokenizer.json'))
    tokenizer.encode_special_tokens = True
    lookup = {}
    for label, data in [('train', train), ('development', dev)]:
        pairs = list(signatures(tokenizer, [x for x, _ in data]))
        lookup[label] = ({x[0] for x in pairs}, {x[1] for x in pairs})
    summary = {
        'scope': 'Exact and normalized input overlaps with 6.1 adaptation and development prompts. No pretraining or semantic overlap audit.',
        'split': manifest['split'], 'sha256': writer['sha256'], 'recipe': meta,
        'inputs': digest(baseline / 'main-requests.jsonl'), 'modes': {}, 'phases': {}
    }
    hits = []
    for phase in ['main', 'controls', 'stress-results']:
        rows = [json.loads(s) for s in (baseline / (phase+'.jsonl')).read_text(encoding='utf8').splitlines()]
        stat = Counter(rows=len(rows))
        for row, (exact, folded) in zip(rows, signatures(tokenizer, [r['ids'] for r in rows])):
            mode = row['mode']
            stats = [stat]
            if phase == 'main':
                sub = summary['modes'].setdefault(mode, Counter())
                sub['rows'] += 1
                stats.append(sub)
            same = [k for k, (idx, _) in lookup.items() if exact in idx]
            similar = [k for k, (_, idx) in lookup.items() if folded in idx]
            for result in stats:
                result['exact'] += bool(same)
                result['normalized'] += bool(similar)
                for label in lookup:
                    result[label+'Exact'] += label in same
                    result[label+'Normalized'] += label in similar
            if same or similar:
                hits.append(dict(key=row['key'], phase=phase, family=row['family'], mode=mode, world=row['world'],
                                 exact=same, normalized=similar))
        summary['phases'][phase] = stat
    summary['hits'] = hits
    (args.out / 'overlap.json').write_text(json.dumps(summary, indent=2)+'\n', encoding='utf8')
    print('Adaptation prompt overlaps', summary['phases'])


if __name__ == '__main__':
    main()
