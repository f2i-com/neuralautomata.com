"""Learned precedence and support use the frozen lexical role predictions. No traversal."""
import torch,numpy as np
import json,base64
from syntax13 import Reader13,roles
from net14 import load,pair_features,OPS
from lnca.io import ROOT

ORDER='countsNoise-11'
GATE='mixed-11'
THRESHOLD=.5

def rank(ids,a,b,p):
    n=len(ids)
    if p.shape!=(n*(n-1)//2,) or not np.isfinite(p).all() or (p<0).any() or (p>1).any():
        raise ValueError('Expected one probability for each operation pair')
    wins=np.zeros(n,dtype=int)
    sums=np.zeros(n)
    wins+=np.bincount(np.where(p>.5,a,b),minlength=n)
    sums+=np.bincount(a,weights=p,minlength=n)+np.bincount(b,weights=1.-p.astype(float),minlength=n)
    # Every transitive triple has exactly one vertex with two wins.
    cycles=n*(n-1)*(n-2)//6-int(sum(wins*(wins-1)//2))
    return [ids[j] for j in np.lexsort((np.arange(n),-sums,-wins))],cycles

def export():
    out={'order':ORDER,'gate':GATE,'threshold':THRESHOLD}
    for name,k in [(ORDER,'pair'),(GATE,'support')]:
        with np.load(ROOT/f'weights/{name}.npz',allow_pickle=False) as f:
            out[k]={key:base64.b64encode(f[key].astype('<f4').tobytes()).decode() for key in f}
    return ('window.POLICY14='+json.dumps(out,separators=(',',':'))+';\n').encode()

class Reader14:
    def __init__(self,order=ORDER,gate=GATE,threshold=THRESHOLD,features=None):
        self.tagger=Reader13(features=features)
        self.features=self.tagger.features
        self.pair=load(order)
        self.support=load(gate)
        self.threshold=threshold

    def gate_input(self,x,records):return x[:,:,:448]

    def inputs(self,x,records):
        return x,self.gate_input(x,records),[{} for _ in records]

    @torch.inference_mode()
    def details(self,items,limit=6,explain=True):
        if not 1<=limit<=64:raise ValueError('Expected 1 to 64 reads')
        chunk=128 if limit<=6 else 24
        for pos in range(0,len(items),chunk):
            records=self.features.extract(items[pos:pos+chunk],80 if limit<=6 else 1024)
            x=self.features.matrix(records)
            x,signals,metadata=self.inputs(x,records)
            yes=self.support(signals).double().sigmoid().numpy()
            tags=[roles(r,y)[0] for r,y in zip(records,self.tagger.model(x).numpy())]
            data=[pair_features([(t['word'],t['role']) for t in row]) for row in tags]
            probs=self.pair(torch.from_numpy(np.concatenate([d[3] for d in data]))).double().sigmoid().numpy()
            if probs.shape!=(sum(len(z[1]) for z in data),) or not np.isfinite(yes).all():
                raise ValueError('Invalid classifier batch')
            off=0
            for r,t,(ids,a,b,_),s,info in zip(records,tags,data,yes,metadata,strict=True):
                p=probs[off:off+len(a)]
                off+=len(a)
                order,cycles=rank(ids,a,b,p)
                ok=len(r[2])==1 and 0<len(order)<=limit and sum(u['role']=='target' for u in t)==1
                candidate=(r[2][0][1],[t[j]['emit'] for j in order]) if ok else None
                # A non-link in an intermediate position would be an invalid memory address.
                if candidate and any(t[j]['role']=='target' for j in order[:-1]):candidate=None
                veto=bool(s<self.threshold or info.get('ambiguous',False))
                plan=None if veto else candidate
                if plan:
                    for i,j in enumerate(order,1):t[j]['step']=i
                row=dict(plan=plan,candidate=candidate,order=order,cycles=cycles,support=float(s),
                         rejected=veto,tags=t,**info)
                if explain:row['comparisons']=[dict(left=ids[i],right=ids[j],before=float(v)) for i,j,v in zip(a,b,p)]
                yield row

    def infer(self,items,limit=6):
        return [(r['plan'],r['tags']) for r in self.details(items,limit,False)]

if __name__=='__main__':(ROOT/'viewer/learned.js').write_bytes(export())
