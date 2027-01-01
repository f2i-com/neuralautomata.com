"""Transfer the paired support model and learn a wider context for numeric expressions."""
import torch,numpy as np
import torch.nn.functional as F
from lnca.io import ROOT,write,digest
from syntax13 import Lexicon
from net14 import Support
from wording16 import gate_stream as examples

class Gate(Support):
    def __init__(self):
        super().__init__()
        self.extra=torch.nn.Linear(192,48,bias=False)
        torch.nn.init.zeros_(self.extra.weight)

    def forward(self,x):
        live=x.abs().sum(-1,keepdim=True)>0
        h=self.word(x).relu()*live
        padded=F.pad(h,(0,0,3,3))
        def near(offsets):
            return torch.cat([padded[:,3+i:3+i+h.size(1)] for i in offsets],-1)
        ctx=(self.context(near([-1,0,1]))+self.extra(near([-2,2,-3,3]))).relu()*live
        return self.output(torch.cat([h.amax(1),ctx.amax(1)],-1)).squeeze(-1)

def load(key):
    model=Gate()
    with np.load(ROOT/f'weights/{key}.npz',allow_pickle=False) as f:
        missing,extra=model.load_state_dict({k:torch.tensor(f[k]) for k in f},strict=False)
    assert not extra and missing==(['extra.weight'] if key=='pair-11' else [])
    return model.eval()

NUMBER=np.zeros(448,np.float32)
NUMBER[0]=6


def prepare(seed,n,device):
    lex=Lexicon()
    groups=list(examples(seed,n))
    rows=[r for block,_ in groups for r in block]
    records=lex.extract([(q,reg) for q,reg,_ in rows],80)
    ids={k:i+1 for i,k in enumerate(lex.cache)}
    x=np.zeros((len(rows),max(len(r[0]) for r in records)),dtype=np.int64)
    for i,(_,keys,_) in enumerate(records):x[i,:len(keys)]=[ids[k] for k in keys]
    y=np.array([ok for _,_,ok in rows],dtype=np.float32)
    matched=np.array([yes for _,yes in groups],dtype=np.float32)
    bank=np.stack([np.zeros(448,np.float32),*lex.cache.values()])
    masked=bank.copy()
    for key,i in ids.items():
        if key.isdecimal():masked[i]=NUMBER
    return [torch.as_tensor(v,device=device) for v in (bank,masked,x,y,matched)]

def fit(seed,mode,data,device):
    torch.manual_seed(seed)
    model=load('pair-11').train().to(device)
    raw,masked,x,y,matched=data
    bank=masked if mode=="masked" else raw
    if not len(y) or len(y)%96:raise ValueError('Use complete batches')
    steps=len(y)//96
    opt=torch.optim.AdamW(model.parameters(),lr=.001,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0001)
    hist=[]
    for i in range(steps):
        sl=slice(i*96,(i+1)*96)
        z=model(bank[x[sl]])
        loss=F.binary_cross_entropy_with_logits(z,y[sl])
        a,b,c,d=z.reshape(-1,4).unbind(-1)
        # Bring twin scores together and favour either positive over either negative.
        penalty=F.softplus(2-torch.minimum(a,b)+torch.maximum(c,d))
        agreement=(a.sigmoid()-b.sigmoid()).square()+(c.sigmoid()-d.sigmoid()).square()
        loss=loss+((.12*penalty+.35*agreement)*matched[i*24:(i+1)*24]).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        sch.step()
        if (i+1)%100==0 or i+1==steps:hist.append([i+1,loss.item()])
    key=f'{mode}-{seed}'
    path=ROOT/f'weights/{key}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in model.state_dict().items()})
    info=dict(seed=seed,arm=mode,steps=steps,batch=96,positive=int(y.sum()),negative=int(len(y)-y.sum()),
        quartets=int(matched.sum()),loss=hist,parameters=sum(p.numel() for p in model.parameters()),sha=digest(path))
    write(ROOT/f'results/fit-{key}.json',info)
    print(key,info['positive'],info['quartets'],hist[-1],flush=True)
