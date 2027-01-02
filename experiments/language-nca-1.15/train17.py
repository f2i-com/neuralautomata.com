"""Update a contextual role reader, a time selector and a support classifier."""
import argparse
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from lnca.io import ROOT,write,digest
from syntax13 import Lexicon
from roles15 import load_head,fit,prepare
from gate16 import NUMBER,load as load_gate
from wording17 import gate_stream,role_stream

WINDOW=(-4,-3,-2,-1,1,2,3)
DATE=NUMBER.copy()
DATE[0],DATE[1]=0,6

class Selector(nn.Module):
    def __init__(self):
        super().__init__()
        self.word=nn.Linear(448,32)
        self.context=nn.Linear(len(WINDOW)*32,48)
        self.output=nn.Linear(48,1)

    def forward(self,near):
        h=self.word(near).relu()*(near.abs().sum(-1,keepdim=True)>0)
        return self.output(self.context(h.flatten(1)).relu()).flatten()

def selector(key):
    model=Selector()
    with np.load(ROOT/f'weights/{key}.npz',allow_pickle=False) as f:
        model.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return model.eval()

def role_data(seed,n,device):
    lex=Lexicon()
    data,counts=prepare(lex,seed,n,device,role_stream)
    for j,k in enumerate(lex.cache,1):
        if k.isdecimal():data[0][j]=torch.as_tensor(NUMBER,device=device)
    return data,counts

def support_data(seed,n,device):
    lex=Lexicon()
    rows=list(gate_stream(seed,n))
    records=lex.extract([(q,reg) for q,reg,_,_ in rows],80)
    ids={k:j+1 for j,k in enumerate(lex.cache)}
    bank=np.stack([np.zeros(448,np.float32),*lex.cache.values(),DATE])
    digits={ids[k] for k in ids if k.isdecimal()}
    bank[list(digits)]=NUMBER
    x=np.zeros((n,max(len(z[1]) for z in records)),np.int64)
    near,labels,ok=[],[],[]
    for i,((_,keys,_),(_,_,accept,year)) in enumerate(zip(records,rows,strict=True)):
        raw=[ids[k] for k in keys]
        x[i,:len(keys)]=raw
        ok.append(accept)
        for j,a in enumerate(raw):
            if a not in digits:continue
            near.append([raw[j+d] if 0<=j+d<len(raw) else 0 for d in WINDOW])
            labels.append(int(keys[j]==year))
            if labels[-1]:x[i,j]=len(bank)-1
    return [torch.as_tensor(t,device=device) for t in (bank,x,np.float32(ok),np.asarray(near),np.float32(labels))]

def update(model,bank,x,y,seed,key,learning,steps):
    model=model.train().to(x.device)
    opt=torch.optim.AdamW(model.parameters(),lr=learning,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00008)
    hist=[]
    for i in range(steps):
        sl=slice(len(x)*i//steps,len(x)*(i+1)//steps)
        z=model(bank[x[sl]])
        loss=F.binary_cross_entropy_with_logits(z,y[sl])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        sch.step()
        if (i+1)%100==0:hist.append([i+1,loss.item()])
    path=ROOT/f'weights/{key}-{seed}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in model.state_dict().items()})
    write(ROOT/f'results/fit-{key}-{seed}.json',dict(seed=seed,arm=key,steps=steps,n=len(x),positive=int(y.sum()),
          parameters=sum(p.numel() for p in model.parameters()),loss=hist,sha=digest(path)))
    print(key,seed,len(y),int(y.sum()),hist[-1],flush=True)

def train(seed,device):
    steps=800
    data,counts=role_data(seed,steps*96,device)
    fit(seed,'context17',load_head('context16-11').state_dict(),data,counts,device,steps)
    del data
    train_support(seed,device,steps)

def train_support(seed,device,steps=800):
    bank,x,y,near,time=support_data(seed,steps*96,device)
    torch.manual_seed(seed)
    update(Selector(),bank,near,time,seed,'selector',.003,steps)
    update(load_gate('masked-11'),bank,x,y,seed,'scope',.00075,steps)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seeds',type=int,nargs='+',default=[11,23,47])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=p.parse_args()
    torch.set_num_threads(2)
    for seed in args.seeds:train(seed,args.device)
