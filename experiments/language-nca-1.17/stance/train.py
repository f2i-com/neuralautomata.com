"""Small multi-task convolutional network for the utterance about withdrawal."""
import argparse,base64,hashlib,json,math,re
from functools import lru_cache
import numpy as np
import torch
from torch import nn
from lnca.io import ROOT,write,digest
from .generator import examples,N
HERE=ROOT/'stance'
SLOTS=4096
WIDTH=48
OBJECT=['objection','request','other']
INTENT=['bare','yes','no','blocked']
EPOCHS=5
BATCH=192

def tokens(s):
    return re.findall(r"[^\W_]+",s.lower().replace('’',"'"))
@lru_cache(None)
def grams(w):
    def index(part):
        v=7
        for ch in part:v=(v*31+ord(ch))%65521
        return 1+v%(SLOTS-1)
    r='^'+w+'$'
    return [index(r),index(r)]+[index(r[j:j+3]) for j in range(min(12,len(w)))]
def vector(w):
    row=np.zeros(14,dtype=np.int16)
    a=grams(w)
    row[:len(a)]=a
    return row

class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding=nn.Embedding(SLOTS,32,padding_idx=0)
        self.local=nn.Linear(32*3,64)
        self.wide=nn.Linear(64*3,48)
        self.out=nn.Linear(112,7)
    def forward(self,x):
        mask=x.ne(0)
        live=mask.any(-1,keepdim=True)
        a=self.embedding(x).sum(-2)/mask.sum(-1,keepdim=True).clamp(min=1).sqrt()
        def conv(x,layer):
            padded=nn.functional.pad(x,(0,0,1,1))
            ctx=torch.cat([padded[:,:-2],x,padded[:,2:]],-1)
            return layer(ctx).relu()*live
        b=conv(a,self.local)
        c=conv(b,self.wide)
        return self.out(torch.cat([b.amax(1),c.amax(1)],1))

def data(seed):
    vocab={};x=np.zeros((N,WIDTH),np.int16);y=np.zeros((N,2),np.int16)
    sha=hashlib.sha256()
    seen={}
    for i,(s,a,b) in enumerate(examples(seed)):
        sha.update((json.dumps([s,a,b],ensure_ascii=False)+'\n').encode())
        words=tokens(s)
        assert 0<len(words)<=WIDTH
        assert seen.setdefault(tuple(words),(a,b))==(a,b),s
        x[i,:len(words)]=[vocab.setdefault(w,len(vocab)+1) for w in words]
        y[i]=[a,b]
    assert i+1==N
    table=np.stack([np.zeros(14,np.int16)]+[vector(w) for w in vocab])
    meta=dict(rows=N,stream=sha.hexdigest(),vocab=len(vocab),objects=np.bincount(y[:,0]).tolist(),intents=np.bincount(y[:,1]).tolist())
    return x,table,y,meta

def train(seed,device):
    torch.manual_seed(seed)
    x,bank,y,info=data(seed)
    x,bank,y=[torch.as_tensor(a,dtype=torch.long,device=device) for a in (x,bank,y)]
    m=Net().to(device);opt=torch.optim.AdamW(m.parameters(),lr=.003,weight_decay=.01)
    sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,EPOCHS*N//BATCH,eta_min=.0002)
    hist=[]
    for ep in range(EPOCHS):
        counts=[]
        for batch in torch.randperm(N,device=device).split(BATCH):
            u=bank[x[batch]]
            # Occasionally leave only word fragments to encourage morphological transfer.
            u[:,:,:2]*=(torch.rand((*u.shape[:2],1),device=device)>.14)
            z=m(u)
            a,b=z[:,:3],z[:,3:]
            gold=y[batch]
            loss=nn.functional.cross_entropy(a,gold[:,0])+nn.functional.cross_entropy(b,gold[:,1])
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(m.parameters(),1.)
            opt.step();sched.step()
            counts.append(torch.stack([(v.argmax(1)==gold[:,i]).sum() for i,v in enumerate([a,b])]))
        hist.append(torch.stack(counts).sum(0).tolist())
        print(seed,ep+1,hist[-1],flush=True)
    path=HERE/f'net-{seed}.npz'
    np.savez(path,**{k:v.detach().cpu().numpy() for k,v in m.state_dict().items()})
    write(HERE/f'fit-{seed}.json',dict(seed=seed,epochs=EPOCHS,batch=BATCH,parameters=sum(p.numel() for p in m.parameters()),
        sha=digest(path),history=hist,**info))
def load(seed=11):
    net=Net()
    with np.load(HERE/f'net-{seed}.npz',allow_pickle=False) as f:
        net.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return net.eval()
@torch.inference_mode()
def predict(net,strings):
    if not strings:return []
    table={};bank=[np.zeros(14,np.int16)]
    x=np.zeros((len(strings),WIDTH),np.int64)
    for i,s in enumerate(strings):
        for j,w in enumerate(tokens(s)[:WIDTH]):
            if w not in table:table[w]=len(bank);bank.append(vector(w))
            x[i,j]=table[w]
    a=torch.from_numpy(np.stack(bank)).long()
    z=torch.cat([net(a[t]) for t in torch.from_numpy(x).split(128)]).double()
    return [dict(object=OBJECT[i],score=p,intent=INTENT[j],intentScore=q)
            for (p,i),(q,j) in zip(results(z[:,:3]),results(z[:,3:]),strict=True)]
def results(z):
    p,i=z.softmax(-1).max(-1)
    return zip(p.tolist(),i.tolist(),strict=True)
def packed():
    return {k:base64.b64encode(t.numpy().astype('<f4').tobytes()).decode() for k,t in load().state_dict().items()}
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seeds',nargs='+',type=int,default=[11,23,47])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=p.parse_args()
    torch.set_num_threads(2)
    for seed in args.seeds:train(seed,args.device)
