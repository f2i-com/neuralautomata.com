"""Probe held-out text for long literal matches anywhere in any of four rounds’ training.
The files contain counts and hashes only. Include dev diagnostics separately.
"""
from collections import defaultdict
from itertools import chain
from pathlib import Path
import sys,math
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'v66'))
from language66 import trials,stream,tokenizer,Path,argparse,dump,sha,json,sys,HERE
sys.path.insert(0,str(HERE.parent/'v64/eval'))
from overlap import compute

def windows(ids,n=13):
    return {tuple(ids[i:i+n]) for i in range(len(ids)+1-n)}
def audit(a):
    tok=tokenizer()
    def normalized(x):return compute(tok,x)[0][1]
    groups,_=trials(a)
    dev=defaultdict(set)
    for x,y,g in stream(a.data/'dev.jsonl'):
        if not g.startswith('prose.'):dev[normalized(x)].add(g)
    prompts=set();targets=set();grams=set()
    for group,rows in groups.items():
        for x,y in rows:
            if not group.startswith('prose.'):prompts.add(normalized(x))
            targets.add(sha(y));grams.update(windows(y))
    found=set();seen=set();same=set();cross=defaultdict(set)
    for x,y,g in chain(stream(a.prior/'data/train.jsonl'),stream(a.last/'data/train.jsonl'),stream(a.previous/'data/train.jsonl'),stream(a.data/'train.jsonl')):
        if not g.startswith('prose.'):
            key=normalized(x)
            for d in dev.get(key,[]):cross[d+' vs '+g].add(key)
            if key in prompts:same.add(key)
        k=sha(y)
        if k in targets:seen.add(k)
        found.update(grams.intersection(windows(x+y)))
    summary={'devNormalizedSharedByGroup':{k:len(v) for k,v in cross.items()},'evaluation':{}}
    for group,rows in groups.items():
        checks=[]
        for x,y in rows:
            checks.append(dict(exactTarget=sha(y) in seen,shared13=bool(windows(y)&found),
                           normalizedPrompt=False if group.startswith('prose.') else normalized(x) in same))
        keep=[not any(r.values()) for r in checks]
        out={k:sum(int(r[k]) for r in checks) for k in checks[0]}
        if group.startswith('prose.'):del out['normalizedPrompt']
        out.update(n=len(rows),remaining=sum(keep),ppl={})
        for arm in ('v66','v67','v68','v69'):
            scores=list(stream(a.out/(arm+'-'+group+'.jsonl')))
            assert [sha(x).hex() for x,y in rows]==[r['request'] for r in scores]
            loss=sum(r['loss'] for r,b in zip(scores,keep) if b)
            n=sum(r['tokens'] for r,b in zip(scores,keep) if b)
            out['ppl'][arm]=math.exp(loss/n) if n else None
        summary['evaluation'][group]=out
        print(group,out,flush=True)
    print(summary['devNormalizedSharedByGroup'])
    dump(a.out/'sensitivity.json',summary)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('data','prev','held','out','prior','last','previous'):p.add_argument('--'+k,type=Path,required=True)
    audit(p.parse_args())
