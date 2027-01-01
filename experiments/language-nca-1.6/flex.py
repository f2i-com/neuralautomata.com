"""Second study. Retain a six-read public interface with an explicit research override."""
import json,base64
import torch
from torch import nn
import numpy as np
from lnca.io import ROOT
from lnca.roles import Features,Head,LABELS,EDGES,FIELDS

INVERSE=tuple('inverse:'+k for k in EDGES)
VOCAB=LABELS+list(INVERSE)
GOALS=tuple(FIELDS)+INVERSE
DIR=ROOT/'expanded'

class FlexibleHead(Head):
    def __init__(self,kind):
        super().__init__(kind)
        self.output=nn.Linear(96,len(VOCAB))

def readout(record,logits,limit=6):
    words,keys,starts=record
    y=logits[:len(words)]
    ordinary=y[:,:4].argmax(1)
    score=y[:,4:]-y[:,:4].max(1,keepdims=True)
    target,col=divmod(int(score.argmax()),len(GOALS))
    if score[target,col]<=0:target=-1
    links=[]
    details=[]
    known=dict(starts)
    for t,w in enumerate(words):
        if t in known:role,emit='start',known[t]
        elif t==target:role,emit='target',GOALS[col]
        elif ordinary[t]>0:
            role,emit='link',EDGES[ordinary[t]-1]
            links.append(emit)
        else:role,emit='',''
        details.append(dict(word=w,role=role,emit=emit))
    valid=len(starts)==1 and 0<=target and target not in known and len(links)<limit
    return ((starts[0][1],links+[GOALS[col]]) if valid else None),details

class Expanded:
    def __init__(self,name='pooled_multi-11',features=None):
        self.features=features or Features()
        self.model=FlexibleHead(name.rsplit('-',1)[0])
        with np.load(DIR/f'{name}.npz',allow_pickle=False) as f:
            self.model.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
        self.model.eval()

    @torch.inference_mode()
    def infer(self,items,limit=6):
        if not 1<=limit<=64:raise ValueError('Expected 1–64 reads')
        out=[]
        for i in range(0,len(items),128):
            records=self.features.extract(items[i:i+128])
            y=self.model(self.features.matrix(records)).numpy()
            out.extend(readout(r,z,limit) for r,z in zip(records,y))
        return out

def export(name):
    with np.load(DIR/f'{name}.npz',allow_pickle=False) as f:
        weights={k:base64.b64encode(f[k].astype('<f4').tobytes()).decode() for k in f}
    data=dict(id=name,labels=VOCAB,weights=weights)
    return b'window.PHRASING='+json.dumps(data,separators=(',',':')).encode()+b';\n'
