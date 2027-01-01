"""Adapt the frozen-base reader's lexical head on mixed clauses."""
import torch,numpy as np,argparse
from torch import nn
import torch.nn.functional as F
from collections import Counter
from lnca.io import ROOT,write,digest
from syntax13 import Lexicon,Syntax,GOAL,GOALS,Reader13
from clauses import stream

class Context(Syntax):
    def __init__(self,extended):
        super().__init__()
        if extended:
            self.wide=nn.Linear(96*4,96,bias=False)
            nn.init.zeros_(self.wide.weight)
    def forward(self,x):
        z=self.word(x).relu()*(x[:,:,-3:].sum(-1,keepdim=True)>0)
        p=F.pad(z,(0,0,4,4))
        around=lambda order:torch.cat([p[:,4+i:4+i+z.size(1)] for i in order],dim=2)
        h=self.local(around([0,-1,1,-2,2]))+self.summary(z.amax(1,keepdim=True))
        if hasattr(self,'wide'):h=h+self.wide(around([-3,3,-4,4]))
        return self.output(h.relu()+z)

def load_head(key):
    m=Context(key.startswith('context'))
    with np.load(ROOT/f'weights/{key}.npz',allow_pickle=False) as f:
        m.load_state_dict({k:torch.tensor(f[k]) for k in f})
    return m.eval()

def prepare(lex,seed,n,device,source=stream):
    rows=list(source(seed,n))
    records=lex.extract([(q,r) for q,r,_,_ in rows],80)
    ids={k:i+1 for i,k in enumerate(lex.cache)}
    width=max(len(r[0]) for r in records)
    x=np.zeros((n,width),np.int64)
    flags=np.zeros((n,width,3),np.float32)
    y=np.full((n,width),-100,np.int64)
    counts=Counter()
    for i,((_,_,fields,labels),(_,keys,starts)) in enumerate(zip(rows,records,strict=True)):
        assert len(labels)==len(keys) and len(starts)==1 and len(fields)<=5
        j=starts[0][0]
        y[i,:len(keys)]=labels
        x[i,:len(keys)]=[ids[k] for k in keys]
        flags[i,:j,0]=3
        flags[i,j,1]=3
        flags[i,j+1:len(keys),2]=3
        counts[len(fields)]+=1
    bank=np.stack([np.zeros(448,np.float32),*lex.cache.values()])
    return [torch.as_tensor(a,device=device) for a in (bank,x,flags,y)],dict(counts)

def fit(seed,arm,base,data,counts,device,steps):
    torch.manual_seed(seed)
    m=Context(arm.startswith('context'))
    missing,extra=m.load_state_dict(base,strict=False)
    assert not extra and missing==(['wide.weight'] if arm=='context' else [])
    m.to(device)
    bank,idx,pos,label=data
    opt=torch.optim.AdamW(m.parameters(),lr=.00043 if arm=="context17" else (.00065 if arm=="context16" else .001),weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00008)
    if steps<1 or not len(idx) or len(idx)%steps:raise ValueError('Use complete batches')
    n=idx.shape[0]//steps
    hist=[]
    for step in range(steps):
        sl=slice(step*n,(step+1)*n)
        z=m(torch.cat([bank[idx[sl]],pos[sl]],dim=-1))
        loss=F.cross_entropy(z.flatten(0,1),label[sl].flatten())
        score=z[:,:,GOAL:]-z[:,:,:GOAL].amax(2,keepdim=True)
        score=score.masked_fill(label[sl,:,None]<0,-1e4).flatten(1)
        top,at=label[sl].max(-1)
        code=torch.where(top>=GOAL,1+at*len(GOALS)+top-GOAL,0)
        loss=loss+.035*F.cross_entropy(F.pad(score,(1,0)),code)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        sch.step()
        if (step+1)%100==0 or step+1==steps:hist.append([step+1,loss.item()])
    key=f'{arm}-{seed}'
    path=ROOT/f'weights/{key}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in m.state_dict().items()})
    write(ROOT/f'results/fit-{key}.json',dict(arm=arm,seed=seed,counts=counts,batch=n,steps=steps,loss=hist,
          parameters=sum(p.numel() for p in m.parameters()),sha=digest(path)))
    print(key,counts,hist[-1],flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seeds',type=int,nargs='+',default=[11,23,47])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=p.parse_args()
    torch.set_num_threads(2)
    steps=800
    for seed in args.seeds:
        lex=Lexicon()
        base=Reader13(features=lex).model.state_dict()
        data,counts=prepare(lex,seed,steps*96,args.device)
        for arm in ('local','context'):fit(seed,arm,base,data,counts,args.device,steps)
