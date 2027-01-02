"""Freeze the 1M lexical encoder. Learn field, argument order and assertion status."""
import argparse,re,collections
import torch
from torch import nn
import torch.nn.functional as F
import numpy as np
from lnca.io import ROOT,write,digest
from lnca.tokens import VALUES
from lnca.roles import Features
from language18 import stream

TOKEN=re.compile(r"[^\W_]+|[^\w\s]")
SCALARS={v.lower():v for v in VALUES}
WINDOW=[0,-1,1,-2,2,-3,3]

def markers(text,reg):
    matches=list(TOKEN.finditer(text))
    people={n.lower():slot for n,slot in reg.items()}
    words=[m[0] for m in matches]
    if not words or len(words)>80 or len(text)>300 or any(len(x)>40 for x in words):
        raise ValueError('Enter a single short statement.')
    args=[]
    mapped={}
    for i,m in enumerate(matches):
        key=m[0].lower()
        if key in people:
            args.append((i,people[key],list(m.span()),'name'))
            mapped[key]='P'+str(min(1,len([t for t in args if t[-1]=='name'])-1))
        elif key in SCALARS:
            args.append((i,SCALARS[key],list(m.span()),'value'))
            mapped[key]='P2'
    return args,mapped

class Model(nn.Module):
    def __init__(self):
        super().__init__()
        self.word=nn.Linear(448,72)
        self.context=nn.Linear(72*len(WINDOW),96)
        self.dense=nn.Linear(168,80)
        self.output=nn.Linear(80,9)
    def forward(self,x):
        live=x.abs().sum(-1,keepdim=True)>0
        w=self.word(x).relu()*live
        p=F.pad(w,(0,0,3,3))
        z=torch.cat([p[:,3+i:3+i+x.size(1)] for i in WINDOW],2)
        h=self.context(z).relu()*live
        summary=torch.cat([w.amax(1),h.amax(1)],1)
        return self.output(self.dense(summary).relu())

def load(seed=11):
    net=Model()
    with np.load(ROOT/f'weights/writer18-{seed}.npz',allow_pickle=False) as f:
        net.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return net.eval()

def prepare(rows,device):
    lex=Features()
    reg={'Ada':'P5','Bea':'P6'}
    samples=[(q,markers(q,reg)[1]) for q,*_ in rows]
    records=lex.extract(samples)
    lut={k:j+1 for j,k in enumerate(lex.cache)}
    bank=np.stack([np.zeros(448,np.float32),*lex.cache.values()])
    ids=np.zeros((len(rows),max(len(k) for _,k,_ in records)),np.int64)
    for i,(_,k,_) in enumerate(records):ids[i,:len(k)]=[lut[w] for w in k]
    y=np.asarray([a[1:] for a in rows],dtype=np.int64)
    return [torch.as_tensor(v,device=device) for v in (bank,ids,y)]

def train(seed,device):
    torch.manual_seed(seed)
    steps,batch=1000,96
    rows=list(stream(seed,steps*batch))
    bank,idx,y=prepare(rows,device)
    model=Model().to(device)
    opt=torch.optim.AdamW(model.parameters(),lr=.002,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0001)
    hist=[]
    for step in range(steps):
        s=slice(step*batch,(step+1)*batch)
        z=model(bank[idx[s]])
        yes,field,reverse=y[s].unbind(1)
        binary=F.binary_cross_entropy_with_logits
        loss=binary(z[:,0],yes.float())+F.cross_entropy(z[:,1:8],field)
        loss+=.75*(binary(z[:,8],reverse.clamp_min(0).float(),reduction='none')*(reverse>=0)).sum()/(reverse>=0).sum().clamp_min(1)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step();sch.step()
        if (step+1)%100==0:hist.append([step+1,loss.item()])
    path=ROOT/f'weights/writer18-{seed}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in model.state_dict().items()})
    counts=[dict(collections.Counter(a[i] for a in rows)) for i in (1,2,3)]
    write(ROOT/f'results/fit-writer18-{seed}.json',dict(seed=seed,steps=steps,batch=batch,counts=counts,loss=hist,
             parameters=sum(p.numel() for p in model.parameters()),sha=digest(path)))
    print(seed,counts,hist[-1],flush=True)

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--seeds',type=int,nargs='+',default=[11,23,47])
    cli.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=cli.parse_args()
    torch.set_num_threads(2)
    for seed in args.seeds:train(seed,args.device)
