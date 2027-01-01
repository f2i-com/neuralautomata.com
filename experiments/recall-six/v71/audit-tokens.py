"""Independently read every serialized row back against the binary training feed."""
from pathlib import Path
from collections import Counter
import sys, json, numpy as np
from guard import digest,stream,dump
from train71 import plan
def audit(d):
    src=d/'data'
    spec=json.loads((src/'data.json').read_text())
    rec=json.loads((d/'train/learned/recipe.json').read_text())
    assert spec==rec['trainData']
    ix=np.load(src/'index.npy',allow_pickle=False)
    words=np.memmap(src/'tokens.u16',dtype='<u2',mode='r')
    assert digest(src/'train.jsonl')==spec['train']['sha256']
    assert digest(src/'index.npy')==spec['source']['index'] and digest(src/'tokens.u16')==spec['source']['tokens']
    groups=Counter()
    pos=n=target=0
    for x,y,kind in stream(src/'train.jsonl'):
        length=len(x)+len(y)
        start,width,split,g=ix[n]
        assert pos==start and width==length and len(x)==split
        assert words[pos:pos+length].tolist()==x+y
        if kind.startswith('prose.'):
            assert g==5 and len(x)==12 and min(x+y)>=5
        else:
            assert x[0]==1 and x[-1]==2 and y[-1]==3
        groups[kind]+=length
        n+=1;pos+=length;target+=len(y)
    assert n==len(ix)==spec['train']['rows']
    assert pos==spec['train']['tokens']==len(words)==400_000_000
    assert target==spec['train']['supervised']
    assert groups=={k:v['tokens'] for k,v in spec['train']['groups'].items()}
    order,key=plan(ix,rec['budget'])
    assert len(order)==rec['steps'] and key==rec['order']
    padded=0
    for p,c,ids in order:
        span=ix[ids,1].astype(np.int64)-1
        padded+=int(len(span)*span.max()-span.sum())
    report=dict(rows=n,tokens=pos,targets=target,sequenceInputs=pos-n,padding=padded,updates=len(order),
        permutation=key,lastMixed=max(i+1 for i,(phase,_,_) in enumerate(order) if phase==1),minID=int(words.min()),maxID=int(words.max()))
    dump(d/'token-audit.json',report)
    print(report)
if __name__=='__main__':audit(Path(sys.argv[1]))
