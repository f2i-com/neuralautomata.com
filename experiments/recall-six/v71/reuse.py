"""Check how much of the 7.1 pass is literal rehearsal of earlier training files.
Count a token as shared only when covered by a contiguous 13-token match.
This includes boilerplate and conversation markers. No training text is emitted.
"""
from guard import raw, grams, digest, dump, stream
from pathlib import Path
from collections import Counter, defaultdict
import json, sys, time

def covered(s, starts, earlier):
    end=0
    n=0
    for j,window in enumerate(grams(s)):
        if window in earlier:
            n+=max(0,j+13-max(j,end,starts))
            end=j+13
    return n

def check():
    # Verify that overlapping windows, gaps and partial supervision work.
    text=raw(list(range(36)))
    windows=list(grams(text))
    selected={windows[j] for j in [0,2,4,21,23]}
    for first in range(37):
        expected=len({i for j in (0,2,4,21,23) for i in range(j,j+13) if i>=first})
        assert covered(text,first,selected)==expected

def run(base,out):
    check()
    before=time.monotonic()
    inputs=set(); pairs=set(); windows=set()
    sources={}
    for version in range(65,71):
        file=base/f'recall{version}-work/data/train.jsonl'
        sources[version]=digest(file)
        for x,y,_ in stream(file):
            a,b=raw(x),raw(y)
            inputs.add(a)
            pairs.add((a,b))
            windows.update(grams(a+b))
        print(version,len(inputs),len(pairs),len(windows),round(time.monotonic()-before,1),flush=True)
    data=out/'data'
    source=json.loads((data/'data.json').read_text())
    assert digest(data/'train.jsonl')==source['train']['sha256']
    groups=defaultdict(Counter)
    responses=Counter()
    for i,(x,y,g) in enumerate(stream(data/'train.jsonl')):
        if i%250000==0:print(i,round(time.monotonic()-before,1),flush=True)
        if g.startswith('local.'):g='chat'
        elif g.startswith('v71.'):g='sustained'
        elif g.startswith('extra.'):g='extra.read' if g=='extra.read' else 'extra.chat'
        elif g.startswith('v70.'):g='earlier-context'
        elif not g.startswith('prose.'):g='rehearsal'
        a,b=raw(x),raw(y)
        if g=='sustained':responses[b]+=1
        full=(a,b) in pairs
        n=len(x)+len(y)
        count=covered(a+b,0,windows)
        share=covered(a+b,len(x),windows) if count else 0
        assert 0<=share<=min(len(y),count)<=n
        assert not full or n<13 or count==n
        groups[g].update(rows=1,identicalInput=int(a in inputs),identicalPair=int(full),tokens=n,
            identicalPairTokens=n*int(full),shared13=count,targets=len(y),shared13Targets=share)
    total=sum(groups.values(),Counter())
    assert total['tokens']==400000000 and total['targets']==252638073
    report=dict(earlier=sources,source=source['train']['sha256'],total=total,groups=groups,
        sustainedAnswers=dict(rows=sum(responses.values()),distinct=len(responses),top=max(responses.values()),
                              singleton=sum(v==1 for v in responses.values())))
    dump(out/'reuse.json',report)
    print(total)
if __name__=='__main__':run(Path(sys.argv[1]),Path(sys.argv[2]))
