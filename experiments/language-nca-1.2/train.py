"""Matched wording, context and spelling controls. Only short questions enter optimization."""
from collections import Counter
import time,sys,argparse
import torch
import torch.nn.functional as F
import numpy as np
from lnca.speech import examples
from lnca.roles import Head,Features,decode
from lnca.io import ROOT,write,digest

def prepare(features,seed,n,device,simple=False):
    rows=list(examples(seed,n,simple=simple))
    parsed=features.extract([(q,reg) for q,reg,_,_ in rows])
    width=max(len(p[0]) for p in parsed)
    ids={k:i+1 for i,k in enumerate(features.cache)}
    x=np.zeros((n,width),np.int64)
    flags=np.zeros((n,width,3),np.float32)
    y=np.full((n,width),-100,np.int64)
    counts=Counter()
    for i,((_,_,fs,labels),(words,keys,starts)) in enumerate(zip(rows,parsed)):
        assert len(labels)==len(keys) and len(starts)==1 and len(fs)<=3
        j=starts[0][0]
        y[i,:len(labels)]=labels
        x[i,:len(keys)]=[ids[k] for k in keys]
        flags[i,:j,0]=3
        flags[i,j,1]=3
        flags[i,j+1:len(keys),2]=3
        counts[len(fs)]+=1
    lookup=np.stack([np.zeros(448,np.float32),*features.cache.values()])
    return [torch.as_tensor(arr,device=device) for arr in (lookup,x,flags,y)],dict(counts)

def fit(device,kind,seed,data,counts,dev,steps):
    torch.manual_seed(seed)
    bank,idx,pos,label=data
    model=Head(kind).to(device)
    opt=torch.optim.AdamW(model.parameters(),lr=.003,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0002)
    n=idx.shape[0]//steps
    assert n*steps==idx.shape[0]
    history=[]
    start=time.perf_counter()
    for step in range(steps):
        sl=slice(step*n,(step+1)*n)
        z=model(torch.cat([bank[idx[sl]],pos[sl]],dim=-1))
        loss=F.cross_entropy(z.flatten(0,1),label[sl].flatten())
        if kind.startswith('pooled'):
            # Train the competition among all candidate targets, including a null option.
            scores=z[:,:,4:]-z[:,:,:4].amax(2,keepdim=True)
            scores=scores.masked_fill(label[sl,:,None]<0,-1e4).flatten(1)
            goal=label[sl].clamp(min=0)
            at=goal.argmax(-1)
            top=goal.amax(-1)
            code=torch.where(top>=4,1+at*6+top-4,0)
            loss=loss+.04*F.cross_entropy(F.pad(scores,(1,0)),code)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        sch.step()
        if (step+1)%100==0 or step==0:history.append([step+1,loss.item()])
    model.eval()
    inputs,records,goals=dev
    with torch.no_grad():
        outputs=model.cpu()(inputs).numpy()
    passed=[decode(r,z)[0]==g for r,z,g in zip(records,outputs,goals)]
    path=ROOT/f'weights/{kind}-{seed}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in model.state_dict().items()})
    meta=dict(variant=kind,seed=seed,by_depth=counts,steps=steps,batch=n,parameters=sum(p.numel() for p in model.parameters()),
              dev=sum(passed),valid_dev=sum(p and g is not None for p,g in zip(passed,goals)),valid_total=sum(bool(g) for g in goals),
              total=len(goals),loss=history,seconds=time.perf_counter()-start,sha=digest(path))
    write(ROOT/f'results/fit-{kind}-{seed}.json',meta)
    print(kind,seed,meta['dev'],meta['valid_dev'],meta['valid_total'],meta['loss'][-1],flush=True)

def run(args):
    torch.set_num_threads(2)
    features=Features()
    rows=list(examples(290031,1200))
    records=features.extract([(q,r) for q,r,_,_ in rows])
    dev=features.matrix(records),records,[(next(iter(r.values())),fs) if fs else None for _,r,fs,_ in rows]
    for seed in args.seeds:
        for simple in (False,True):
            variants=[k for k in args.variants if (k in ('narrow','pooled_narrow'))==simple]
            if not variants:continue
            data,counts=prepare(features,seed,96*args.steps,args.device,simple)
            for k in variants:fit(args.device,k,seed,data,counts,dev,args.steps)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--steps',type=int,default=600)
    p.add_argument('--seeds',nargs='+',type=int,default=[11,23,47])
    p.add_argument('--variants',nargs='+',choices=['context','local','spelling','narrow','pooled','pooled_chars','pooled_narrow','pooled_decoder'],default=['context','local','spelling','narrow','pooled','pooled_chars','pooled_narrow','pooled_decoder'])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    run(p.parse_args())
