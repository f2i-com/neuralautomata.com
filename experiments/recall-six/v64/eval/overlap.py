"""Audit inputs that the model actually saw, including evidence and truncation.

The structural mask deliberately over-masks titlecase places as well as names.
Single-turn matches are reported separately from complete-prompt collisions.
"""
from collections import Counter
from functools import lru_cache
from pathlib import Path
import hashlib
import json
import re
import sys
import unicodedata
import struct

HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from adapt import examples, tokenizer, digest


def rows(path):
    with path.open(encoding='utf8') as stream:
        for line in stream:
            if line.strip():
                yield json.loads(line)


def sha(text):
    return hashlib.sha256(text.encode('utf8')).digest()


def exact(ids):
    return hashlib.sha256(struct.pack('<'+'H'*len(ids),*ids)).digest()


@lru_cache(maxsize=150000)
def normal(text):
    value=unicodedata.normalize('NFKC',text).replace('’','').replace("'",'')
    words=re.findall(r'[\w-]+',value)
    literal=' '.join(w.casefold() for w in words)
    structural=[]
    for w in words:
        if (w[:1].isupper() and w not in {'I','You','It','He','She','What','Which','Whose','Do','Did','Who','Where','When','Why','Can','How','On','In','Does','The','Is','Has','And','A','An','My','Your','We','Are','Actually','No','Yes','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'}) or w.casefold() in ('will','may'):
            if not structural or structural[-1]!='<name>':
                structural.append('<name>')
        else:
            structural.append(w.casefold())
    return literal,' '.join(structural)


def compute(tok,ids):
    # Use literal role boundaries. A completion or label is never appended.
    fields=[[],[]]
    turns=[]
    positions=[i for i,code in enumerate(ids) if code in (1,2,3)]+[len(ids)]
    for a,b in zip(positions,positions[1:]):
        value=normal(tok.decode(ids[a+1:b]))
        for i,text in enumerate(value):
            fields[i].append(str(ids[a])+' '+text)
        if ids[a]==1:
            turns.append(tuple(sha(x) for x in value))
    return (exact(ids),*[sha('\n'.join(field)) for field in fields]),turns


def audit(run,train):
    tok=tokenizer()
    lookup={}
    for arm in ('new','mixed'):
        spec=json.loads((train/arm/'writer.json').read_text(encoding='utf8'))['recipe']
        for f,h in spec['source'].items():
            assert digest(HERE/f)==h,f
        data,dev,meta=examples(arm,smoke=spec['smoke'],seed=spec['seed'])
        assert meta==spec['data']
        for split,items in [('train',data),('development',dev)]:
            table=[set() for _ in range(5)]
            for ids,_ in items:
                values,turns=compute(tok,ids)
                for i,v in enumerate(values):
                    table[i].add(v)
                for a,b in turns:
                    table[3].add(a)
                    table[4].add(b)
            lookup[arm+'/'+split]=table
            print(arm,split,len(items),[len(s) for s in table],flush=True)
        assert not (lookup[arm+'/train'][0]&lookup[arm+'/development'][0])
        del data,dev
    parser_paths=[train/'parser',train.parent/'parser',train/'reader']
    parser=next((p for p in parser_paths if (p/'train.jsonl').is_file() and (p/'dev.jsonl').is_file()),None)
    sources={}
    if parser:
        for split in ('train','dev'):
            source=parser/(split+'.jsonl')
            forms={normal(r['text']) for r in rows(source)}
            lookup['parser/'+split]=[set(),set(),set(),{sha(a) for a,b in forms},{sha(b) for a,b in forms}]
            sources[split]=digest(source)
    collections={}
    for folder in ['legacy','live','fresh']:
        for src in sorted((run/folder).glob('*.jsonl')):
            if src.stem.endswith('changes') or src.stem in ('cases','labels','collisions','stress'):
                continue
            for row in rows(src):
                if 'ids' in row:
                    collections.setdefault((folder+'/'+row['family'],exact(row['ids'])),(row['key'],row['ids']))
    report={'parser':sources,'writerCounts':{},'requests':{},'singleTurns':{}}
    for arm,tables in lookup.items():
        report['writerCounts'][arm]=[len(v) for v in tables]
    matches=[]
    for (scope,_),(key,ids) in collections.items():
        values,_=compute(tok,ids)
        stats=report['requests'].setdefault(scope,Counter())
        stats['distinct']+=1
        for arm,tables in lookup.items():
            if arm.startswith('parser/'):
                continue
            for i,label in enumerate(('exact','normalised','masked')):
                if values[i] in tables[i]:
                    stats[arm+'/'+label]+=1
                    matches.append(dict(key=key,scope=scope,split=arm,match=label))
    user={}
    for row in rows(run/'challenge.jsonl'):
        group=row['family']
        for text,kind in [(row['question'],'question')]+[(u,'context') for u,a in row['history']]:
            user.setdefault(group+'/'+kind,set()).add(tuple(sha(v) for v in normal(text)))
    for group,words in user.items():
        counts=report['singleTurns'][group]=Counter(distinct=len(words))
        for arm,table in lookup.items():
            for pair in words:
                for i,label in enumerate(('normalised','masked')):
                    if pair[i] in table[3+i]:
                        counts[arm+'/'+label]+=1
    (run/'matches.jsonl').write_text(''.join(json.dumps(x)+'\n' for x in matches),encoding='utf8')
    (run/'overlap.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
    print('Data audit complete',len(matches),'whole-request hits',flush=True)


if __name__=='__main__':
    audit(Path(sys.argv[1]), Path(sys.argv[2]))
