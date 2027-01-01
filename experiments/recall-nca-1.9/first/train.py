"""Fit an independent binary scope decision per candidate on anonymous clause structures.

A capital letter denotes a discourse participant. A lower-case letter denotes
a side clause. The rightmost main subject controls bare continuation. No
evaluation transcript, names, values or previous answers are input.
"""
import json,random
import torch
import numpy as np
from torch import nn
from scope import features,ROOT

TRAIN=['A','AA','AAA','AB','ABB','AAB','Aa','aA','Ab','bA','AbA','ABb','AAb','AaA','BbB','ABBA','AABb','ABcB','ABCC']
DEV=['ABCCC','ABcBB','AbAcA','BbBB','AAABb','AbcA','ABbC','AAAbA','ABCDE']
def make(rng,shape):
    ctrl=next(c for c in reversed(shape) if c.isupper())
    fields=rng.sample(range(6),len(shape))
    verbs=['be' if r==2 and rng.random()<.6 or r>=3 and rng.random()<.3 else 'do' for r in fields]
    aux=rng.choices(['do','be','either'],[4,2,4])[0]
    focus=rng.choices(['plain','both','first','last','field'],[8,3,1,2,5])[0]
    target=(rng.choice(fields) if rng.random()<.83 else rng.randrange(6)) if focus=='field' else -1
    valid=[rng.random()>.075 for _ in shape]
    core=[j for j,x in enumerate(shape) if x==ctrl]
    frames=[];truth=[]
    for i,s in enumerate(shape):
        frames.append(dict(rel=fields[i],verb=verbs[i],first=i==core[0],last=i==core[-1],
                           inside=s.islower(),root=s.upper()==ctrl,single=len(core)==1,
                           passive=fields[i]>=3 and verbs[i]=='be',same=bool(i and shape[i-1]==s),live=valid[i]))
        if focus=='field':take=i in core and fields[i]==target
        elif focus=='both':take=i in core and len(core)>=2
        elif focus=='first':take=i==core[0]
        elif focus=='last':take=i==core[-1]
        else:take=i in core and (aux=='either' or verbs[i]==aux)
        truth.append(float(take and valid[i]))
    return features(frames,aux,focus,target),truth

def dataset(seed,n,shapes):
    rng=random.Random(seed);inputs=[];labels=[];offsets=[]
    for _ in range(n):
        x,y=make(rng,rng.choice(shapes))
        offsets.append(len(labels))
        inputs.extend(x);labels.extend(y)
    return torch.tensor(np.array(inputs),dtype=torch.float32),torch.tensor(labels),np.asarray(offsets)

def main():
    torch.set_num_threads(2)
    x,y,_=dataset(19001,24000,TRAIN)
    xx,yy,groups=dataset(19002,2500,DEV)
    (ROOT/'runs').mkdir(exist_ok=True)
    for seed in range(6):
        torch.manual_seed(seed)
        m=nn.Sequential(nn.Linear(x.shape[1],48),nn.ReLU(),nn.Linear(48,1))
        opt=torch.optim.AdamW(m.parameters(),lr=.018)
        loss=nn.BCEWithLogitsLoss()
        for step in range(1200):
            j=torch.randint(len(x),(384,))
            score=loss(m(x[j]).flatten(),y[j])
            opt.zero_grad(set_to_none=True);score.backward();opt.step()
        weights=[v.detach().numpy().astype(float).round(7).tolist() for v in m.parameters()]
        with torch.no_grad():miss=((m(xx).flatten()>0)!=yy.bool()).numpy()
        stats=dict(seed=seed,train_frames=len(x),dev_frames=len(xx),errors=int(miss.sum()),
                   dev_groups=len(groups),wrong_groups=int(np.maximum.reduceat(miss,groups).sum()))
        print(stats,flush=True)
        (ROOT/f'runs/scope-{seed}.json').write_text(json.dumps(dict(stats=stats,weights=weights),separators=(',',':'))+'\n')
if __name__=='__main__':main()
