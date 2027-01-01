"""Shared neural resolver for delayed qualifiers over a set of pending claims."""
import argparse,collections,hashlib
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
from dialogue111 import REG,ORD,stream
from lnca.tokens import FIELDS,PERSON,VALUES
from lnca.roles import Features
from lnca.io import ROOT,digest,write
from train19 import context,LOCAL,WIDE

FAR=[0,-5,5,-10,10]
STEPS,BATCH=1750,128
POS={**{w:i for i,w in enumerate(ORD)},'former':0,'earlier':0,'initial':0,'earliest':0,
     'last':-1,'latter':-1,'latest':-1,'final':-1,'later':-1,'recent':-1}
def ground(words,ops,reg):
    lookup={k.casefold():v for k,v in reg.items()}
    lookup.update({v.casefold():v for v in VALUES})
    keys=[];marks=[[] for _ in ops]
    for w in words:
        k=w.casefold();val=lookup.get(k)
        slot='P0' if val in PERSON else 'P2' if val else None
        keys.append(('<'+slot+'>' if slot else k,w,slot))
        for i,op in enumerate(ops):
            m=1
            if val:m=2 if val==op[2] else 3 if val==op[4] else 4
            elif k in POS:
                pos=POS[k]
                m=5 if (pos if pos>=0 else len(ops)-1)==i else 6
            marks[i].append(m)
    return keys,marks

class Head(nn.Module):
    def __init__(self):
        super().__init__()
        self.word=nn.Linear(460,80)
        self.local=nn.Linear(80*len(LOCAL),96)
        self.wide=nn.Linear(96*len(WIDE),80)
        self.far=nn.Linear(80*len(FAR),64)
        self.mark=nn.Linear(144,2)
        self.hidden=nn.Linear(240,96)
        self.out=nn.Linear(96,4)
    def forward(self,x,m,f):
        live=m.ne(0).unsqueeze(-1)
        t=F.one_hot(m,7)[:,:,1:]
        h=F.one_hot(f,6)[:,None,:].expand(-1,x.size(1),-1)
        w=self.word(torch.cat([x,t.float()*4,h.float()*3],-1)).relu()*live
        a=self.local(context(w,LOCAL)).relu()*live
        b=self.wide(context(a,WIDE)).relu()*live
        c=self.far(context(b,FAR)).relu()*live
        pooled=torch.cat([v.amax(1) for v in (a,b,c)],-1)
        return self.out(self.hidden(pooled).relu()),self.mark(torch.cat([b,c],-1))

def load(seed=11):
    net=Head()
    with np.load(ROOT/f'weights/later-{seed}.npz',allow_pickle=False) as f:
        net.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return net.eval()

def prepare(seed,n):
    table={};x=np.zeros((n,48,4),np.int16)
    y=np.zeros((n,2),np.int16)
    row=0;size=0;sha=hashlib.sha256()
    for count,(ops,words,labels,cues,refs) in enumerate(stream(seed),1):
        keys,marks=ground(words,ops,REG)
        sha.update((' '.join(words)+'\n').encode())
        ids=[]
        for k,w,slot in keys:
            if k not in table:table[k]=(len(table)+1,w,slot)
            ids.append(table[k][0])
        size=max(size,len(words))
        for i,op in enumerate(ops):
            x[row,:len(words),0]=ids
            x[row,:len(words),1]=marks[i]
            x[row,cues[i],2]=1;x[row,refs[i],3]=1
            y[row]=[labels[i],FIELDS.index(op[3])]
            row+=1
            if row==n:break
        if row==n:break
    feat=Features()
    feat.extract([(w,{w:s} if s else {}) for _,w,s in table.values()])
    bank=np.stack([np.zeros(448,np.float32),*(feat.cache[k] for k in table)])
    print('Prepared',seed,count,size,bank.shape,flush=True)
    return (bank,x[:,:size],y),dict(turns=count,stream=sha.hexdigest(),classes=np.bincount(y[:,0]).tolist())

def train(seed,device,steps):
    data,meta=prepare(seed,steps*BATCH)
    bank,x,y=[torch.as_tensor(a,device=device) for a in data]
    torch.manual_seed(seed)
    net=Head().to(device)
    opt=torch.optim.AdamW(net.parameters(),lr=.0017,weight_decay=.012)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00008)
    weight=torch.tensor([2.5,3.],device=device)
    hist=[]
    for i in range(steps):
        sl=slice(i*BATCH,(i+1)*BATCH)
        k=x[sl].long();m=k[:,:,1];t,f=y[sl].long().unbind(1)
        z,b=net(F.dropout(bank[k[:,:,0]],.05),m,f)
        loc=F.binary_cross_entropy_with_logits(b,k[:,:,2:].float(),reduction='none',pos_weight=weight)
        loss=F.cross_entropy(z,t)+1.3*(loc.sum(-1)*m.ne(0)).sum()/m.ne(0).sum()
        opt.zero_grad(set_to_none=True);loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
        opt.step();sch.step()
        if (i+1)%250==0:
            hist.append([i+1,loss.item(),int((z.argmax(-1)==t).sum())])
            print(seed,hist[-1],flush=True)
    path=ROOT/f'weights/later-{seed}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in net.state_dict().items()})
    write(ROOT/f'results/fit111-{seed}.json',dict(seed=seed,steps=steps,batch=BATCH,loss=hist,
          parameters=sum(t.numel() for t in net.parameters()),sha=digest(path),**meta))

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seeds',nargs='+',type=int,default=[11,23,47])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--steps',type=int,default=STEPS)
    args=p.parse_args()
    torch.set_num_threads(2)
    for seed in args.seeds:train(seed,args.device,args.steps)
