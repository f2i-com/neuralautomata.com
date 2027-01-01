"""Train a read/return/abstain classifier using anonymous source rows at depths 1–5."""
import json
import numpy as np
import torch
from torch import nn
from control import ROOT,features,network
from previous.dialogue import Reader

def dataset(seed,rng_seed,size,depths):
    rng=np.random.default_rng(rng_seed)
    bank=np.zeros((size,8,28),dtype=np.float32)
    labels=[]; steps=[]
    for k in range(size):
        n=int(rng.choice(depths))
        i=int(rng.integers(1,n+1)) if rng.random()<.7 else n
        person=i<n or rng.random()<.6
        value=int(rng.integers(12,28) if person else rng.integers(0,12))
        kind=int(rng.choice(5,p=[.60,.12,.12,.08,.08]))
        group=rng.choice(8,size=int(rng.integers(2,6)),replace=False)
        if kind==0:bank[k,group[:rng.integers(1,len(group)+1)],value]=1
        elif kind==2:
            bank[k,group[0],value]=1
            bank[k,group[1],12+(value+1-12)%16]=1
        elif kind==3:bank[k,group[0],value]=rng.uniform(.02,.92)
        elif kind==4:
            alpha=rng.uniform(.1,.9)
            bank[k,group[0],value]=alpha
            bank[k,group[0],(value+1)%28]=1-alpha
        labels.append(2 if kind else int(i==n))
        steps.append((i,n))
    probs=Reader(seed).read(bank)
    return np.stack([features(i,n,b,p) for (i,n),b,p in zip(steps,bank,probs)]),np.array(labels)

def fit(seed):
    torch.manual_seed(seed+1110)
    x,y=dataset(seed,11101,9000,[1,2,3,4,5])
    xx,yy=dataset(seed,11102,2200,[6])
    xt=torch.tensor(x,dtype=torch.float32)
    yt=torch.tensor(y,dtype=torch.long)
    model=nn.Sequential(nn.Linear(xt.shape[1],24),nn.ReLU(),nn.Linear(24,3))
    opt=torch.optim.AdamW(model.parameters(),lr=.014,weight_decay=.003)
    for _ in range(1050):
        j=torch.randint(len(xt),(192,))
        loss=nn.functional.cross_entropy(model(xt[j]),yt[j])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
    arrays=[v.detach().numpy().astype(float).round(8) for v in model.parameters()]
    preds=network(xx,arrays).argmax(-1)
    stats=dict(seed=seed,training=len(x),validation=len(xx),depth=6,misses=int((preds!=yy).sum()),
               parameters=sum(w.size for w in arrays),by_class=np.bincount(yy).tolist())
    print(stats,flush=True)
    (ROOT/f'controllers/read-{seed}.json').write_text(json.dumps(dict(stats=stats,weights=[a.tolist() for a in arrays]),separators=(',',':'))+'\n')

if __name__=='__main__':
    torch.set_num_threads(2)
    (ROOT/'controllers').mkdir(exist_ok=True)
    for seed in range(1,6):fit(seed)
