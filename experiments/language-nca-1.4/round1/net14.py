"""Two small networks. Neither sees the facts or reference traces."""
import torch,numpy as np
from torch import nn
import torch.nn.functional as F
from lnca.io import ROOT
from syntax13 import BOUNDARIES

OPS=['link','prefix','target']
def pair_features(words):
    """Endpoints and counts of predicted roles and separators strictly between them."""
    indices=[i for i,(_,role) in enumerate(words) if role in OPS]
    marks=np.zeros((len(words)+1,4),dtype=np.float32)
    for j,(w,k) in enumerate(words):
        if k in ('open','link','prefix'):marks[j+1,('open','link','prefix').index(k)]=1
        if w.casefold() in BOUNDARIES:marks[j+1,3]=1
    a,b=np.triu_indices(len(indices),1)
    if not len(a):return indices,a,b,np.empty((0,10),np.float32)
    c=np.cumsum(marks,axis=0)
    ids=np.array(indices)
    op=np.eye(3,dtype=np.float32)[[OPS.index(words[i][1]) for i in indices]]
    gap=c[ids[b]]-c[ids[a]+1]
    gap[:,3]=np.minimum(gap[:,3],1)
    return indices,a,b,np.concatenate((op[a],op[b],gap),axis=1)

class Compare(nn.Module):
    def __init__(self,counts=False):
        super().__init__()
        self.counts=counts
        self.input=nn.Linear(13 if counts else 10,32)
        self.output=nn.Linear(32,1)
    def forward(self,x):
        if self.counts:
            # Use bounded, general count comparisons to extrapolate to long spans.
            a,b,c=x[:,6],x[:,7],x[:,8]
            contrasts=torch.stack([a-b,a-c,b-c],1).sign()
            x=torch.cat([x.clamp_max(1),contrasts],1)
        return self.output(self.input(x).relu()).squeeze(-1)

class Support(nn.Module):
    def __init__(self):
        super().__init__()
        self.word=nn.Linear(448,48)
        self.context=nn.Linear(144,48)
        self.output=nn.Linear(96,1)
    def forward(self,x):
        live=x.abs().sum(-1,keepdim=True)>0
        h=self.word(x).relu()*live
        pad=F.pad(h,(0,0,1,1))
        ctx=self.context(torch.cat([pad[:,i:i+h.size(1)] for i in (0,1,2)],-1)).relu()*live
        return self.output(torch.cat([h.amax(1),ctx.amax(1)],-1)).squeeze(-1)

def load(name):
    model=Support() if name.startswith(('support','robust','mixed')) else Compare(name.startswith(('counts','brief')))
    with np.load(ROOT/f'weights/{name}.npz',allow_pickle=False) as f:
        model.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return model.eval()
