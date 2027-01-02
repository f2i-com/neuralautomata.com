"""Small independent neural pre-review model for a fixed Alice city edit."""
import argparse, hashlib, json, re
from collections import Counter
from functools import lru_cache
from pathlib import Path
import numpy as np
import torch
from torch import nn
from .generator import examples

HERE=Path(__file__).resolve().parent
BATCH=192
WIDTH=64
EPOCHS=4
SLOTS=4096

@lru_cache(None)
def index(token):
    # Fixed subject, saved value and proposed value, in that order.
    if token in ('alice','perth','sydney'):
        return ('alice','perth','sydney').index(token)+1
    return 4+int.from_bytes(hashlib.sha256(token.encode()).digest()[:4],'little')%(SLOTS-4)

def encode(turns):
    if not 1<=len(turns)<=3:raise ValueError('Expected one to three turns')
    x=np.zeros((3,WIDTH),dtype=np.int16)
    for i,s in enumerate(turns):
        words=re.findall(r"\w+|[^\s\w]",s.lower().replace('’',"'").replace('“','"').replace('”','"'))
        if len(words)>WIDTH:words=words[:WIDTH//2]+words[-WIDTH//2:]
        if not words:raise ValueError('Empty turn')
        x[i,:len(words)]=list(map(index,words))
    return x

class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.embed=nn.Embedding(SLOTS,40,padding_idx=0)
        self.local=nn.Sequential(nn.Conv1d(40,64,5,padding=2),nn.GELU(),nn.Conv1d(64,64,3,padding=1),nn.GELU())
        self.history=nn.GRU(64,48,batch_first=True)
        self.out=nn.Linear(48,1)

    def forward(self,x):
        b=x.shape[0]
        t=x.reshape(-1,WIDTH)
        h=self.local(self.embed(t).transpose(1,2))
        h=h.masked_fill(t[:,None,:]==0,-1e4).amax(-1).reshape(b,3,64)
        h=self.history(h)[0]
        j=(x[:,:,0]!=0).sum(-1)-1
        return self.out(h[torch.arange(b,device=x.device),j]).flatten()

class Validator:
    def __init__(self,seed=11):
        self.net=Net()
        with np.load(HERE/f'model-{seed}.npz',allow_pickle=False) as z:
            self.net.load_state_dict({k:torch.from_numpy(z[k]) for k in z.files})
        self.net.eval()

    @torch.inference_mode()
    def predict_many(self,groups):
        if not groups:return []
        x=torch.from_numpy(np.stack([encode(turns) for turns in groups])).long()
        return torch.cat([self.net(batch).sigmoid() for batch in x.split(BATCH)]).tolist()

    def predict(self,turns):
        return self.predict_many([turns])[0]

def train(seed,device):
    torch.manual_seed(seed)
    sha=hashlib.sha256()
    data=[];labels=[];counts=Counter()
    for turns,label in examples(seed):
        sha.update((json.dumps([turns,label],ensure_ascii=False,separators=(',',':'))+'\n').encode())
        data.append(encode(turns))
        labels.append(label)
        counts[f'{len(turns)} turns label {label}']+=1
    X=torch.from_numpy(np.stack(data)).to(device=device,dtype=torch.long)
    Y=torch.tensor(labels,dtype=torch.float32,device=device)
    net=Net().to(device)
    opt=torch.optim.AdamW(net.parameters(),lr=.003)
    curve=[]
    for e in range(EPOCHS):
        losses=[];hits=[]
        for idx in torch.randperm(len(Y),device=device).split(BATCH):
            x=X[idx]
            # Mask a few ordinary tokens so unfamiliar vocabulary need not veto an edit.
            x=torch.where((x>=4)&(torch.rand(x.shape,device=device)<.035),4,x)
            logits=net(x)
            loss=nn.functional.binary_cross_entropy_with_logits(logits,Y[idx])
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
            opt.step()
            losses.append(loss.detach())
            hits.append(((logits.detach()>=0)==Y[idx]).sum())
        curve.append(dict(epoch=e+1,loss=torch.stack(losses).mean().item(),correct=torch.stack(hits).sum().item()))
        print(seed,curve[-1],flush=True)
    path=HERE/f'model-{seed}.npz'
    state={k:t.cpu().numpy() for k,t in net.state_dict().items()}
    np.savez(path,**state)
    result=dict(seed=seed,n=len(labels),counts=counts,stream=sha.hexdigest(),epochs=EPOCHS,batch=BATCH,
                curve=curve,parameters=sum(t.size for t in state.values()),width=WIDTH,
                shapes={k:list(t.shape) for k,t in state.items()},sha=hashlib.sha256(path.read_bytes()).hexdigest())
    (HERE/f'fit-{seed}.json').write_bytes((json.dumps(result,indent=2)+'\n').encode())

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--seeds',nargs='+',type=int,default=[11,23,47])
    args=p.parse_args()
    torch.set_num_threads(2)
    for seed in args.seeds:train(seed,args.device)
