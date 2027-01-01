"""Train classifiers for grammatical roles with a held-out short development stream."""
import math,time,argparse
from collections import Counter
import torch
import torch.nn.functional as F
import numpy as np
from syntax13 import Syntax,Lexicon,interpret,GOAL,GOALS,export,DEFAULT
from language import generate
from variety import varied
from lnca.io import ROOT,write,digest

def prepare(feats,seed,n,device,generator=generate):
    rows=list(generator(seed,n))
    records=feats.extract([(q,r) for q,r,_,_ in rows])
    ids={k:i+1 for i,k in enumerate(feats.cache)}
    nwords=max(len(r[0]) for r in records)
    x=np.zeros((n,nwords),np.int64)
    flags=np.zeros((n,nwords,3),np.float32)
    y=np.full((n,nwords),-100,np.int64)
    counts=Counter()
    for i,((q,reg,fields,labels),(words,keys,starts)) in enumerate(zip(rows,records,strict=True)):
        assert len(labels)==len(keys) and len(starts)==1 and len(fields)<=3,(q,labels,keys)
        j=starts[0][0]
        y[i,:len(keys)]=labels
        x[i,:len(keys)]=[ids[k] for k in keys]
        flags[i,:j,0]=3
        flags[i,j,1]=3
        flags[i,j+1:len(keys),2]=3
        counts[len(fields)]+=1
    bank=np.stack([np.zeros(448,np.float32),*feats.cache.values()])
    return [torch.as_tensor(a,device=device) for a in (bank,x,flags,y)],dict(counts)

def fit(device,arm,seed,data,counts,dev,steps):
    torch.manual_seed(seed)
    bank,idx,pos,label=data
    m=Syntax(arm).to(device)
    opt=torch.optim.AdamW(m.parameters(),lr=.003,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0002)
    n=idx.shape[0]//steps
    history=[]
    start=time.perf_counter()
    for step in range(steps):
        sl=slice(step*n,(step+1)*n)
        z=m(torch.cat([bank[idx[sl]],pos[sl]],dim=-1))
        loss=F.cross_entropy(z.flatten(0,1),label[sl].flatten())
        scores=z[:,:,GOAL:]-z[:,:,:GOAL].amax(2,keepdim=True)
        scores=scores.masked_fill(label[sl,:,None]<0,-1e4).flatten(1)
        goals=label[sl].clamp(min=0)
        at=goals.argmax(-1)
        top=goals.amax(-1)
        code=torch.where(top>=GOAL,1+at*len(GOALS)+top-GOAL,0)
        loss=loss+.035*F.cross_entropy(F.pad(scores,(1,0)),code)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        sch.step()
        if (step+1)%100==0 or step==0:history.append([step+1,loss.item()])
    m.eval()
    inputs,records,goals=dev
    with torch.no_grad():outputs=m.cpu()(inputs).numpy()
    passed=[interpret(r,y)[0]==g for r,y,g in zip(records,outputs,goals)]
    path=ROOT/f'weights/{arm}-{seed}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in m.state_dict().items()})
    info=dict(variant=arm,seed=seed,by_depth=counts,steps=steps,batch=n,parameters=sum(p.numel() for p in m.parameters()),
              dev=sum(passed),valid_dev=sum(p and g is not None for p,g in zip(passed,goals)),valid_total=sum(bool(g) for g in goals),
              total=len(goals),loss=history,seconds=time.perf_counter()-start,sha=digest(path))
    write(ROOT/f'results/fit-{arm}-{seed}.json',info)
    print(arm,seed,info['dev'],info['valid_dev'],info['valid_total'],history[-1],flush=True)

def run(a):
    torch.set_num_threads(2)
    feats=Lexicon()
    rows=list(generate(27513,1600))
    records=feats.extract([(q,r) for q,r,_,_ in rows])
    dev=feats.matrix(records),records,[(next(iter(r.values())),fs) if fs else None for _,r,fs,_ in rows]
    for seed in a.seeds:
        for gen,arms in [(generate,['syntax','chars']),(varied,['varied'])]:
            wanted=[x for x in a.variants if x in arms]
            if not wanted:continue
            data,counts=prepare(feats,seed,a.steps*96,a.device,gen)
            print(seed,counts,flush=True)
            for arm in wanted:fit(a.device,arm,seed,data,counts,dev,a.steps)
    if (ROOT/f'weights/{DEFAULT}.npz').exists():(ROOT/'viewer/syntax.js').write_bytes(export())

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--steps',type=int,default=1100)
    p.add_argument('--seeds',type=int,nargs='+',default=[11,23,47])
    p.add_argument('--variants',nargs='+',choices=['syntax','chars','varied'],default=['syntax','chars','varied'])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    run(p.parse_args())
