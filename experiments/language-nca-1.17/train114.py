"""Fit separate direction and follow-up networks on synthetic conversations."""
import argparse,hashlib
import numpy as np
import torch
import torch.nn.functional as F
from language114 import REG,stream
from train112 import load as base
from lnca.tokens import FIELDS
from lnca.roles import Features
from lnca.io import ROOT,digest,write
from train111 import ground,Head
BATCH=128
STEPS={'dir':1050,'link':2150}

def load(kind,seed=11):
    net=Head()
    with np.load(ROOT/f'weights/{kind}114-{seed}.npz',allow_pickle=False) as f:
        net.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return net.eval()

def prepare(kind,seed,n):
    table={};x=np.zeros((n,48,4),np.int16)
    y=np.zeros((n,2),np.int16)
    row=0;size=0;sha=hashlib.sha256()
    for count,(ops,words,labels,cues,refs) in enumerate(stream(kind,seed),1):
        keys,marks=ground(words,ops,REG)
        sha.update((' '.join(words)+'\n').encode())
        ids=[]
        for k,w,slot in keys:
            if k not in table:table[k]=(len(table)+1,w,slot)
            ids.append(table[k][0])
        size=max(size,len(words))
        if not ops:marks=[[1]*len(words)]
        for i,op in enumerate(ops or [None]):
            x[row,:len(words),0]=ids
            x[row,:len(words),1]=marks[i]
            x[row,cues[i],2]=1;x[row,refs[i],3]=1
            y[row]=[labels[i],FIELDS.index(op[3]) if op else 0]
            row+=1
            if row==n:break
        if row==n:break
    feat=Features()
    feat.extract([(w,{w:s} if s else {}) for _,w,s in table.values()])
    bank=np.stack([np.zeros(448,np.float32),*(feat.cache[k] for k in table)])
    print('Prepared',seed,count,size,bank.shape,flush=True)
    return (bank,x[:,:size],y),dict(turns=count,stream=sha.hexdigest(),classes=np.bincount(y[:,0]).tolist())

def train(kind,seed,device):
    steps=STEPS[kind]
    data,meta=prepare(kind,seed,steps*BATCH)
    bank,x,y=[torch.as_tensor(a,device=device) for a in data]
    torch.manual_seed(seed)
    net=base('bind',seed).train().to(device)
    opt=torch.optim.AdamW(net.parameters(),lr=.0011,weight_decay=.012)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00008)
    weight=torch.tensor([5.,5.] if kind=='dir' else [3.,3.],device=device)
    hist=[]
    for i in range(steps):
        sl=slice(i*BATCH,(i+1)*BATCH)
        k=x[sl].long();m=k[:,:,1];t,f=y[sl].long().unbind(1)
        z,b=net(F.dropout(bank[k[:,:,0]],.05),m,f)
        loc=F.binary_cross_entropy_with_logits(b,k[:,:,2:].float(),reduction='none',pos_weight=weight)
        loss=F.cross_entropy(z,t)+1.4*(loc.sum(-1)*m.ne(0)).sum()/m.ne(0).sum()
        opt.zero_grad(set_to_none=True);loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
        opt.step();sch.step()
        if (i+1)%250==0:
            hist.append([i+1,loss.item(),int((z.argmax(-1)==t).sum())])
            print(seed,hist[-1],flush=True)
    path=ROOT/f'weights/{kind}114-{seed}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in net.state_dict().items()})
    write(ROOT/f'results/fit-{kind}114-{seed}.json',dict(seed=seed,steps=steps,batch=BATCH,loss=hist,
          parameters=sum(t.numel() for t in net.parameters()),sha=digest(path),**meta))

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seeds',nargs='+',type=int,default=[11,23,47])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--kinds',nargs='+',choices=['dir','link'],default=['dir','link'])
    args=p.parse_args()
    torch.set_num_threads(2)
    for seed in args.seeds:
        for kind in args.kinds:train(kind,seed,args.device)
