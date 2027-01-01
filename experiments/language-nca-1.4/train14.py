"""Fit pairwise precedence and whole-question support independently."""
import argparse,random
from collections import Counter
import numpy as np,torch
from torch.nn import functional as F
from lnca.io import ROOT,write,digest
from syntax13 import Lexicon
from tasks14 import annotated,support_stream,robust_stream,mixed_stream
from net14 import Support, Compare,pair_features

def make_pairs(seed,n,depth,noise=False):
    r=random.Random(seed+7126)
    xs=[];ys=[];counts=Counter()
    for labels in annotated(seed,n,depth):
        # Simulate missing noun markers. Leave all operation IDs and their relative
        # order untouched. No labels are sampled from any evaluation panel.
        if noise and r.random()<.12:
            labels=[(w,'' if role=='open' else role,num) for w,role,num in labels]
        ids,a,b,data=pair_features([(w,k) for w,k,_ in labels])
        ranks=np.array([labels[i][2] for i in ids])
        xs.append(data)
        ys.append(ranks[a]<ranks[b])
        counts[len(ids)]+=1
    return torch.tensor(np.concatenate(xs)),torch.tensor(np.concatenate(ys),dtype=torch.float32),dict(counts)

def prepare_gate(lex,seed,n,gen=support_stream):
    labels=list(gen(seed,n))
    records=lex.extract([(q,r) for q,r,_ in labels],80)
    ids={k:i+1 for i,k in enumerate(lex.cache)}
    x=np.zeros((len(labels),max(len(r[0]) for r in records)),dtype=np.int64)
    for i,(_,keys,_) in enumerate(records):x[i,:len(keys)]=[ids[k] for k in keys]
    y=torch.tensor([v for _,_,v in labels],dtype=torch.float32)
    return torch.from_numpy(x),y,dict(Counter(int(o[2]) for o in labels))

def fit(seed,device,arm):
    torch.manual_seed(seed)
    bank=None
    if arm in ('support','robust','mixed'):
        m=Support()
        lex=Lexicon()
        x,y,counts=prepare_gate(lex,seed,76800,mixed_stream if arm=='mixed' else robust_stream if arm=="robust" else support_stream)
        vx,vy,_=prepare_gate(lex,1400001,1800)
        bank=torch.tensor(np.stack([np.zeros(448,np.float32),*lex.cache.values()]),device=device)
        steps,batch=800,96
    else:
        limit={'short':3,'wide':5,'counts':5,'brief':3,'countsNoise':5,'countsTiny':3}[arm]
        m=Compare(arm in ('counts','brief','countsNoise','countsTiny'))
        x,y,counts=make_pairs(seed,9000,limit,arm in ("countsNoise","countsTiny"))
        vx,vy,_=make_pairs(1400001,1000,limit)
        steps,batch=700,256
    x,y,vx,vy=[v.to(device) for v in (x,y,vx,vy)]
    m.to(device)
    opt=torch.optim.AdamW(m.parameters(),lr=.004 if bank is not None else .018,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0003)
    hist=[]
    for i in range(steps):
        idx=slice(i*batch,(i+1)*batch) if bank is not None else torch.randint(len(y),(batch,),device=device)
        inp=x[idx] if bank is None else bank[x[idx]]
        logits=m(inp)
        loss=F.binary_cross_entropy_with_logits(logits,y[idx])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1,error_if_nonfinite=True)
        opt.step()
        sch.step()
        if (i+1)%100==0:hist.append([i+1,loss.item()])
    with torch.inference_mode():
        m.eval()
        v=torch.cat([m(z if bank is None else bank[z]) for z in vx.split(128)])
        tab={str(t):[int(((v.sigmoid()>=t)&(vy==1)).sum()),int(((v.sigmoid()<t)&(vy==0)).sum())]
             for t in [.03,.1,.25,.5,.75,.9]}
    name=f'{arm}-{seed}'
    path=ROOT/f'weights/{name}.npz'
    np.savez(path,**{k:t.cpu().numpy() for k,t in m.state_dict().items()})
    write(ROOT/f'results/fit-{name}.json',dict(arm=arm,seed=seed,batch=batch,steps=steps,datapoints=len(y),
        counts=counts,loss=hist,dev=[int(vy.sum()),int(len(vy)-vy.sum())],correct=tab,
        parameters=sum(t.numel() for t in m.parameters()),sha=digest(path)))
    print(name,counts,hist[-1],tab['0.5'],len(vy),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--arms',nargs='+',default=['short','wide','support','counts','robust','mixed','brief','countsNoise','countsTiny'])
    p.add_argument('--seeds',nargs='+',type=int,default=[11,23,47])
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    a=p.parse_args()
    torch.set_num_threads(2)
    for seed in a.seeds:
        for arm in a.arms:fit(seed,a.device if arm in ('support','robust','mixed') else 'cpu',arm)
