"""Transfer the original support model, with a matched-pair training control."""
import argparse
import torch,numpy as np
import torch.nn.functional as F
from collections import Counter
from lnca.io import ROOT,write,digest
from syntax13 import Lexicon
from net14 import load
from contrast import examples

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
    return [torch.as_tensor(v,device=device) for v in (bank,x,y,matched)]

def fit(seed,mode,data,device):
    torch.manual_seed(seed)
    model=load('mixed-11').train().to(device)
    bank,x,y,matched=data
    if not len(y) or len(y)%96:raise ValueError('Use complete batches')
    steps=len(y)//96
    opt=torch.optim.AdamW(model.parameters(),lr=.0016,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0001)
    hist=[]
    for i in range(steps):
        sl=slice(i*96,(i+1)*96)
        z=model(bank[x[sl]])
        loss=F.binary_cross_entropy_with_logits(z,y[sl])
        if mode=='pair':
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

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seeds',type=int,nargs='+',default=[11,23,47])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=p.parse_args()
    torch.set_num_threads(2)
    for seed in args.seeds:
        data=prepare(seed,96*800,args.device)
        for mode in ['plain','pair']:fit(seed,mode,data,args.device)
