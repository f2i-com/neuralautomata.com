"""Compare actual, token-limited requests with adaptation data. Never export chats."""
from pathlib import Path
from collections import Counter
import sys,json

sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'v64/eval'))
from overlap import normal,sha,compute,rows,tokenizer,digest,exact

def audit(root,run):
    tok=tokenizer()
    meta=json.loads((root/'data.json').read_text(encoding='utf8'))
    tables={}
    count={}
    for split in ['train','dev']:
        path=root/(split+'.jsonl')
        assert digest(path)==meta[split]['sha256']
        index=[set() for _ in range(5)]
        for ids,_,_ in rows(path):
            values,turns=compute(tok,ids)
            for i,h in enumerate(values):
                index[i].add(h)
            for x,y in turns:
                index[3].add(x);index[4].add(y)
        tables[split]=index
        count[split]=[len(x) for x in index]
    forms={}
    for folder in ['legacy','routed','live','fresh','reserved']:
        for src in sorted((run/folder).glob('v*.jsonl')):
            for row in rows(src):
                forms.setdefault((folder+'/'+row['family'],exact(row['ids'])),(row['key'],row['ids']))
    report=dict(data={split:meta[split]['sha256'] for split in tables},counts=count,trainDevShared=[len(a&b) for a,b in zip(tables['train'],tables['dev'])],requests={},userTurns={})
    hits=[]
    for (scope,_),(key,ids) in forms.items():
        values,_=compute(tok,ids)
        stats=report['requests'].setdefault(scope,Counter())
        stats['distinct']+=1
        for split,index in tables.items():
            for i,criterion in enumerate(('exact','normalized','masked')):
                if values[i] in index[i]:
                    stats[split+'/'+criterion]+=1
                    hits.append(dict(key=key,scope=scope,split=split,criterion=criterion))
    user={}
    for file in ('challenge','reserved'):
        for row in rows(run/(file+'.jsonl')):
            for name,value in [('question',row['question'])]+[('history',q) for q,_ in row['history']]:
                user.setdefault(file+'/'+row['family']+'/'+name,set()).add(tuple(sha(v) for v in normal(value)))
    for scope,session in user.items():
        stats=report['userTurns'][scope]=Counter(distinct=len(session))
        for split,index in tables.items():
            for pair in session:
                for i,criterion in enumerate(('normalized','masked')):
                    if pair[i] in index[3+i]:stats[split+'/'+criterion]+=1
    (run/'overlap-hits.jsonl').write_text(''.join(json.dumps(row)+'\n' for row in hits),encoding='utf8')
    (run/'overlap.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
    print('Prompts',len(forms),'matches',Counter(h['criterion'] for h in hits))

if __name__=='__main__':
    audit(Path(sys.argv[1]),Path(sys.argv[2]))
