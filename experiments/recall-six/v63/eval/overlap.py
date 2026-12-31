"""Rebuild the 6.3 training splits and check whole inputs and individual user turns."""
from collections import Counter
import json
from pathlib import Path
import sys
import unicodedata
import re
import hashlib
import runpy
HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from adapt import examples, RELEASE, digest, Tokenizer
# The 6.2 and 6.1 training helpers both expose eval.overlap. Pin the original.
signatures = runpy.run_path(str(HERE.parent / 'v61/eval/overlap.py'))['signatures']


def read(path):
    return json.loads(path.read_text(encoding='utf8'))


def lines(path):
    return [json.loads(row) for row in path.read_text(encoding='utf8').splitlines()]


def fold(text):
    text = unicodedata.normalize('NFKC', text.casefold()).replace('’', '').replace("'", '')
    return hashlib.sha256(' '.join(re.findall(r'\w+', text)).encode()).digest()


def messages(tokenizer, records):
    pieces = set()
    for x, _ in records:
        # In this trainer user text begins at 1 and ends just before 2.
        for pos, value in enumerate(x):
            if value == 1:
                pieces.add(tuple(x[pos+1:x.index(2, pos+1)]))
    return {fold(tokenizer.decode(list(piece))) for piece in pieces}


def main(run):
    writer = read(HERE/'writer.json')
    assert writer['sha256'] == digest(HERE/'recall.bin')
    for file, sha in writer['recipe']['source'].items():
        assert digest(HERE/file) == sha, file
    tok = Tokenizer.from_file(str(RELEASE/'tokenizer.json'))
    tok.encode_special_tokens = True
    train, dev, meta = examples(False)
    assert writer['recipe']['data'] == meta
    index, user_turns = {}, {}
    for label, data in [('train', train), ('development', dev)]:
        index[label] = [set(seq) for seq in zip(*signatures(tok, [x for x, _ in data]))]
        user_turns[label] = messages(tok, data)
        print(label, len(data), len(index[label][0]), 'unique inputs')
    assert not (index['train'][0] & index['development'][0])
    del train, dev
    output = {'model':writer['sha256'], 'scopes':{}, 'matches':[]}

    def audit(label, rows):
        summary = Counter(rows=len(rows))
        for (item, ids), pair in zip(rows, signatures(tok, [ids for _, ids in rows]), strict=True):
            for pos, measure in enumerate(['exact','normalised']):
                hits = [key for key, splits in index.items() if pair[pos] in splits[pos]]
                if hits:
                    output['matches'].append(dict(scope=label, id=item, type=measure, splits=hits))
                    summary[measure] += 1
        output['scopes'][label] = summary
        print(label, summary)

    for phase in ('main', 'controls', 'stress-results', 'open'):
        audit(phase, [(r['key'], r['ids']) for r in lines(run/'v63'/(phase+'.jsonl'))])
    for arm in ['v62', 'v63']:
        audit('pilot/'+arm, [(x['input']['id'], x['input']['ids']) for x in read(run/'fresh'/arm/'traces.json')])
        chats = lines(run/'chats'/(arm+'.jsonl'))
        audit('new/'+arm, [(str(i), r['ids']) for i,r in enumerate(chats[:220])])
        audit('earlier/'+arm, [(str(i), r['ids']) for i,r in enumerate(chats[220:])])
    turns = {}
    for chat in lines(run/'chats'/'cases.jsonl'):
        if chat.get('previous'):
            continue
        for row in chat['turns']:
            # Check the unfamiliar part separately from the conventional counterpart.
            message = chat['history'][0][0] if row['kind']=='tell' else row['question']
            turns.setdefault(row['kind'],set()).add(fold(message))
    output['singleTurns'] = {
        label:dict(distinct=len(entries), **{split:len(entries & known) for split,known in user_turns.items()})
        for label,entries in turns.items()
    }
    print(output['singleTurns'])
    (run/'overlap.json').write_text(json.dumps(output, indent=2)+'\n', encoding='utf8')


if __name__=='__main__':
    main(Path(sys.argv[1]))
