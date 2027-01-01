"""Replay handwritten held-out English with no access to its labels at inference."""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import sys
import unicodedata

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
os.environ['OPENBLAS_NUM_THREADS'] = '1'
sys.path.insert(0, str(ROOT))

TRANSCRIPT_HASH = '438f3b5ae1c0783b006e38fc83ecfdc34a6cafa7d27a7ce42cf35543a478a0f1'


def lower(name):
    return unicodedata.normalize('NFC', name.replace('’', "'")).lower()


def expected(past, subject, relation):
    reports = {}
    for kind, speaker, who, what, obj in past:
        if (who, what) == (subject, relation):
            if kind == '-':
                reports.pop(speaker, None)
            else:
                reports[speaker] = obj
    vals = set(reports.values())
    if not vals:
        return 'Unknown'
    if len(vals) == 1:
        return vals.pop()
    return 'Conflict'


def probe(session):
    # The disposable copy drains in-flight changes. Only count differences
    # to stored evidence, never changes due solely to normal routing latency.
    copy = session.copy()
    copy.wait(7)
    return copy.bank[-1]


def evaluate(data, seed):
    net = Network(seed)
    for line in data.splitlines():
        if not line:
            continue
        if line.startswith('#'):
            _, scope, case = line.split()
            s = Session(net)
            past = []
            turn = 0
            continue
        turn += 1
        truth, text = line.split(' | ')
        kind, *tokens = truth.split()
        q = kind == '?'
        before = probe(s)
        raw = net.parse(text) if args.first else net.parse(text,s.people)
        actual = [raw[key] for key in ('source','person','relation','value')]
        error = raw['error']
        pred = gold = prob = ''
        if q:
            gold = expected(past, *tokens)
            try:
                pred, scores = s.ask(text)
                prob = float(max(scores))
            except ValueError as exc:
                error = str(exc)
            correct = int(lower(pred) == lower(gold))
            roles = not error and list(map(lower, actual[1:3])) == list(map(lower, tokens))
        else:
            error = s.tell(text)['error']
            if kind == '~':
                roles = bool(error) or raw['act'] == 'aside'
            else:
                if kind == '-':
                    tokens.append('')
                past.append((kind, *tokens))
                roles = not error and raw['act'] == {'+':'report', '-':'withdraw'}[kind] and (
                    list(map(lower, tokens)) == list(map(lower, actual)))
            correct = ''
        changed = bool((before != probe(s)).any())
        yield dict(scope=scope, case=case, seed=seed, turn=turn, text=text, plan=truth,
                   kind=kind, parse_act=raw['act'], parse_args=' '.join(actual).strip(),
                   error=error, rejected=int(bool(error)), understood=int(roles), golden=gold,
                   answer=pred, top_probability=prob, correct=correct,
                   changed=int(changed), unintended_write=int(changed and not roles))


def summarize(rows, scope, seed):
    group = [r for r in rows if r['scope'] == scope and (seed == 'all' or r['seed'] == seed)]
    queries = [r for r in group if r['kind'] == '?']
    records = [r for r in group if r['kind'] in '+-']
    noise = [r for r in group if r['kind'] == '~']
    episodes = {(r['case'],r['seed']) for r in queries}
    errors = {(r['case'],r['seed']) for r in queries if not r['correct']}
    return dict(scope=scope, seed=seed, sessions=len(episodes), perfect=len(episodes-errors),
                questions=len(queries), correct=sum(r['correct'] for r in queries),
                rejected_questions=sum(r['rejected'] for r in queries),
                bad_answers=sum(1-r['correct']-r['rejected'] for r in queries),
                intended_edits=len(records), exact_edits=sum(r['understood'] for r in records),
                rejected_edits=sum(r['rejected'] for r in records),
                misparsed_edits=sum(not r['rejected'] and not r['understood'] for r in records),
                false_edit_writes=sum(r['unintended_write'] for r in records),
                distractors=len(noise), rejected_distractors=sum(r['rejected'] for r in noise),
                false_updates=sum(r['changed'] for r in noise),
                total_unintended_writes=sum(r['unintended_write'] for r in group))


def save(path, rows):
    with path.open('w',encoding='utf8',newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--first',action='store_true',help='Use the parser snapshot before the diagnostic change')
    parser.add_argument('--out',type=Path,default=HERE, help='Output directory')
    args=parser.parse_args()
    if args.first:
        import first_recall
        first_recall.ROOT=ROOT
        from first_recall import Network, Session
    else:
        from recall import Network, Session
    args.out.mkdir(exist_ok=True,parents=True)
    prefix='first_' if args.first else ''
    data = (HERE/'conversations.txt').read_text(encoding='utf8')
    assert hashlib.sha256(data.encode()).hexdigest() == TRANSCRIPT_HASH
    from language import examples
    texts={lower(t.split(' | ')[1]) for t in data.splitlines() if ' | ' in t}
    assert len(texts)==113
    for seed,n,split in [(72001,16384,0),(72002,1200,1)]:
        assert all(lower(e[0]) not in texts for e in examples(seed,n,split))
    rows = [row for seed in range(1,6) for row in evaluate(data,seed)]
    summary = [summarize(rows,scope,seed) for scope in ('core','stretch') for seed in [1,2,3,4,5,'all']]
    save(args.out/(prefix+'raw.csv'),rows)
    save(args.out/(prefix+'scores.csv'),summary)
    source='fieldtest/first_recall.py' if args.first else 'recall.py'
    info = {f:hashlib.sha256((ROOT/f).read_text(encoding='utf8').encode()).hexdigest()
            for f in [source,'language.py','fieldtest/conversations.txt','fieldtest/run.py']+
            [f'runs/seed-{i}.json' for i in range(1,6)]}
    (args.out/(prefix+'fingerprints.json')).write_bytes((json.dumps(info,indent=2)+'\n').encode())
    for r in summary:
        if r['seed'] == 'all':
            print(r)
