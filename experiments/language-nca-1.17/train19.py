"""Learn factual scope and argument order from word features, with a frozen 1M backbone."""
import argparse,collections
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
from lnca.io import ROOT,digest,write
from lnca.tokens import GROUPS
from lnca.roles import Features
from train18 import markers,TOKEN
from language19 import stream

BATCH,STEPS=128,1350
LOCAL=[0,-1,1,-2,2,-3,3]
WIDE=[0,-3,3,-6,6]
TYPES=['city','colour','job']
SEEDS=[11,23,47]

def context(x,offsets):
    width=max(offsets)
    p=F.pad(x,(0,0,width,width))
    return torch.cat([p[:,width+t:width+t+x.size(1)] for t in offsets],-1)

class Head(nn.Module):
    def __init__(self):
        super().__init__()
        self.word=nn.Linear(456,80)
        self.local=nn.Linear(80*len(LOCAL),96)
        self.wide=nn.Linear(96*len(WIDE),80)
        self.hidden=nn.Linear(256,112)
        self.out=nn.Linear(112,12)
    def forward(self,x,marks):
        live=marks.ne(0).unsqueeze(-1)
        pos=F.one_hot(marks,9)[:,:,1:].float()*3
        w=self.word(torch.cat([x,pos],-1)).relu()*live
        a=self.local(context(w,LOCAL)).relu()*live
        b=self.wide(context(a,WIDE)).relu()*live
        z=torch.cat([layer.amax(1) for layer in (w,a,b)],-1)
        return self.out(self.hidden(z).relu())

def positions(args,n):
    # Preceding, inside, following, first and second name, then three scalar types.
    p=[1 if not args or i<args[0][0] else 3 if i>args[-1][0] else 2 for i in range(n)]
    name=4
    for j,v,_,kind in args:
        if kind=='value':p[j]=6+next(i for i,f in enumerate(TYPES) if v in GROUPS[f])
        else:p[j]=name;name=5
    return p

def load(seed=11):
    head=Head()
    with np.load(ROOT/f'weights/writer19-{seed}.npz',allow_pickle=False) as f:
        head.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return head.eval()

def prepare(lex,seed,device):
    # Cache the frozen vectors once per word, never per fact or sentence.
    reg={'Ada':'P5','Bea':'P6'}
    n=BATCH*STEPS
    ids=np.zeros((n,80),np.int32)
    flags=np.zeros_like(ids)
    targets=[]
    lut={}
    for i,(text,scope,field,order) in enumerate(stream(seed,n)):
        args,mapping=markers(text,reg)
        assert len(args)==2,text
        words=TOKEN.findall(text)
        flags[i,:len(words)]=positions(args,len(words))
        for j,w in enumerate(words):
            key=w.casefold()
            slot=mapping.get(key)
            if slot:key='<'+slot+'>'
            if key not in lut:lut[key]=(len(lut)+1,w,{w:slot} if slot else {})
            ids[i,j]=lut[key][0]
        targets.append([scope,field,order])
    lex.extract([(w,mapping) for _,w,mapping in lut.values()])
    bank=np.stack([np.zeros(448,np.float32),*(lex.cache[k] for k in lut)])
    width=int((ids!=0).sum(1).max())
    y=np.array(targets,np.int64)
    counts=[dict(collections.Counter(int(t) for t in c)) for c in y.T]
    return counts,[torch.as_tensor(v,device=device) for v in (bank,ids[:,:width],flags[:,:width].astype(np.int64),y)]

def train(lex,seed,device):
    torch.manual_seed(seed)
    counts,(bank,ids,flags,y)=prepare(lex,seed,device)
    model=Head().to(device)
    opt=torch.optim.AdamW(model.parameters(),lr=.0017,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,STEPS,eta_min=.00008)
    hist=[]
    print('Prepared',seed,tuple(bank.shape),tuple(ids.shape),flush=True)
    for step in range(STEPS):
        s=slice(step*BATCH,(step+1)*BATCH)
        z=model(F.dropout(bank[ids[s]],.055),flags[s])
        kind,field,order=y[s].unbind(1)
        direction=F.binary_cross_entropy_with_logits(z[:,11],order.clamp_min(0).float(),reduction='none')
        binary=torch.logsumexp(z[:,:2],1)-torch.logsumexp(z[:,2:4],1)
        loss=F.cross_entropy(z[:,:4],kind)+F.cross_entropy(z[:,4:11],field)
        loss+=.8*(direction*(order>=0)).sum()/(order>=0).sum().clamp_min(1)
        loss+=.35*F.binary_cross_entropy_with_logits(binary,(kind<2).float())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step();sch.step()
        if (step+1)%150==0:hist.append([step+1,loss.item()])
    path=ROOT/f'weights/writer19-{seed}.npz'
    np.savez(path,**{k:t.cpu().numpy() for k,t in model.state_dict().items()})
    write(ROOT/f'results/fit-writer19-{seed}.json',dict(seed=seed,batch=BATCH,steps=STEPS,
          counts=counts,loss=hist,parameters=sum(t.numel() for t in model.parameters()),sha=digest(path)))
    print(seed,counts,hist[-1],flush=True)

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--seeds',nargs='+',type=int,default=SEEDS)
    cli.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=cli.parse_args()
    torch.set_num_threads(2)
    lex=Features()
    for seed in args.seeds:train(lex,seed,args.device)
