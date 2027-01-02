"""Exact matches with the new reply streams, using the classifier's own tokenisation."""
import hashlib
import json
from eval.continuity114 import read
from lnca.io import ROOT, write
from .generator import examples
from .train import tokens, WIDTH

# The first six variants differ solely in their reply to a common opening.
PAIRS = {v: ('offer', v) for v in ('refuse', 'bare_cancel', 'adopt', 'cancel', 'report', 'negated')}
PAIRS.update(reverse=('objection', 'adopt'), retract=('request', 'cancel'))
SEEDS = (11, 23, 47)

def norm(s):
    return ' '.join(tokens(s)[:WIDTH])

def run():
    panel = read('challenge117/panel.json')
    assert len(panel) == len({r['id'] for r in panel}) == 36
    forms = {}
    for r in panel:
        for key in dict.fromkeys(k for pair in PAIRS.values() for k in pair):
            # Training only contains standalone replies. Include openings in the audit
            # with fixed placeholders so speaker assignments do not inflate the counts.
            line = r[key].format(p='Ada', old='Perth', new='Sydney', article_old='a', article_new='a')
            forms[str(r['id'])+'/'+key] = norm(line)
    targets = set(forms.values())
    seen = set()
    runs = {}
    for seed in SEEDS:
        fit = read(f'stance/fit-{seed}.json')
        sha = hashlib.sha256()
        hits = set()
        for k, (s, a, b) in enumerate(examples(seed), 1):
            sha.update((json.dumps([s, a, b], ensure_ascii=False)+'\n').encode())
            line = norm(s)
            if line in targets:
                hits.add(line)
        assert k == fit['rows'] and sha.hexdigest() == fit['stream']
        runs[str(seed)] = dict(rows=k, stream=sha.hexdigest(),
                               hits=sorted(key for key,v in forms.items() if v in hits))
        seen.update(hits)
    matches = sorted(key for key,v in forms.items() if v in seen)
    drop = {key.split('/')[0] for key in matches}
    clean = [r['id'] for r in panel if str(r['id']) not in drop]
    replies = {b for a,b in PAIRS.values()}
    return dict(per_run=runs, templates=len(forms), distinct=len(targets), hits=matches,
                reply_hits=[key for key in matches if key.split('/')[1] in replies], clean=clean)

if __name__ == '__main__':
    from .freeze import verify
    verify()
    report = run()
    write(ROOT/'stance/overlap.json', report)
    print('Matched', len(report['hits']), 'clean sets', len(report['clean']))
