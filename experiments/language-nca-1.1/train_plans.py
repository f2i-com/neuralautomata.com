"""Paired decoder adaptation. Word boundaries but no per-word alignments are supplied."""
import argparse,random,time,math
import torch,numpy as np
import torch.nn.functional as F
from lnca.planner import load_planner,Planner,ALPHABET,units,predict_units,tune,global_plans
from lnca.tasks import say
from lnca.tokens import ROOT,I,WORDS
from lnca.examples import generate
from lnca.io import write,digest

def alignment_loss(reader,rows,device,temperature=1.):
    parts=[units(reader.c,text,reg)[1] for text,reg,_ in rows]
    lookup={k:i for i,k in enumerate(dict.fromkeys(k for part in parts for k in part))}
    # The same encoder runs on each word. Computing distinct words once is exact.
    logits=predict_units(reader.m,list(lookup))
    n=max(map(len,parts))
    matrix=torch.tensor([[lookup[k] for k in p]+[0]*(n-len(p)) for p in parts],device=device)
    active=(logits[matrix]/temperature).log_softmax(-1)
    gap=torch.full_like(active,-1.e4)
    gap[:,:,0]=0
    # An explicit blank between inputs allows consecutive identical verbs to emit twice.
    logp=torch.stack((active,gap),2).flatten(1,2).transpose(0,1).contiguous()
    lengths=torch.tensor([len(p)*2 for p in parts])
    target_lengths=torch.tensor([len(t) for _,_,t in rows])
    targets=torch.tensor([ALPHABET.index(x) for _,_,t in rows for x in t],device=device)
    return F.ctc_loss(logp,targets,lengths,target_lengths,blank=0)

def sequence_loss(reader,rows,device):
    xs=[];ys=[]
    for text,reg,t in rows:
        prefix=say(reader.c,'S0',text,reg)
        goal=[I['READ']]+[I[x] for x in t]
        xs.append(prefix+goal[:-1])
        ys.append([-100]*(len(prefix)-1)+goal)
    n=max(map(len,xs))
    pad=lambda rows,f: torch.tensor([p+[f]*(n-len(p)) for p in rows],device=device)
    x,y=pad(xs,0),pad(ys,-100)
    h=reader.m(x)[y!=-100]
    return F.cross_entropy(reader.m.logits(h),y[y!=-100])

def fit(kind,seed,device,steps=450,batch=96):
    torch.manual_seed(seed)
    r=random.Random(seed)
    reader=load_planner(device=device)
    m=reader.m.train()
    for k,v in m.named_parameters():v.requires_grad_(tune(k))
    trained=[p for p in m.parameters() if p.requires_grad]
    optimizer=torch.optim.AdamW(trained,lr=.0008,weight_decay=.01,betas=(.9,.95))
    loss_fn=alignment_loss if kind=='aligned' else sequence_loss
    log=[]
    start=time.perf_counter()
    counts=[0,0,0]
    for step in range(steps):
        rows=list(generate(r,batch))
        for _,_,out in rows:counts[len(out)-3]+=1
        optimizer.param_groups[0]['lr']=.0008*min(1,(step+1)/25)*(.55+.45*math.cos(math.pi*step/steps))
        optimizer.zero_grad(set_to_none=True)
        loss=alignment_loss(reader,rows,device,1+3*max(0,1-step/180)) if kind in ('warm','extended') else loss_fn(reader,rows,device)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(trained,1.,error_if_nonfinite=True)
        optimizer.step()
        if (step+1)%100==0 or step==0 or step==steps-1:
            log.append([step+1,loss.item()])
            print(kind,seed,log[-1],flush=True)
    elapsed=time.perf_counter()-start
    m.eval()
    dev=list(generate(random.Random(817319),600))
    items=[(q,reg) for q,reg,t in dev]
    predicted=([p for p,_ in Planner(reader).infer(items)] if not kind.startswith('sequence') else global_plans(reader,items))
    good=sum(p==(t[0],t[1:-1]) for p,(_,_,t) in zip(predicted,dev))
    path=ROOT/f'weights/{kind}-{seed}.npz'
    np.savez(path,**{k:v.detach().cpu().numpy() for k,v in m.state_dict().items() if tune(k)})
    result=dict(kind=kind,seed=seed,steps=steps,batch=batch,training_by_depth=counts,dev_correct=good,
                dev_total=len(dev),learned=sum(p.numel() for p in trained),seconds=elapsed,
                loss=log,sha=digest(path))
    print(kind,seed,'development',good,len(dev),'in',elapsed,flush=True)
    write(ROOT/f'results/training-{kind}-{seed}.json',result)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--seeds',nargs='+',type=int,default=[11,23,47])
    p.add_argument('--kinds',nargs='+',choices=['sequence','aligned','warm','extended','sequence-long'],default=['aligned','sequence','warm','extended','sequence-long'])
    a=p.parse_args()
    torch.set_num_threads(2)
    for seed in a.seeds:
        for kind in a.kinds:fit(kind,seed,a.device,900 if kind in ('extended','sequence-long') else 450)
