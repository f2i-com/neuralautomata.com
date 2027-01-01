"""Train short fixed-budget studies on variable-length controlled conversations."""
import argparse
import hashlib
import json
import random
import time
from pathlib import Path
import torch
import torch.nn.functional as F
from model import Grid, EMPTY, VARIANTS

ROOT=Path(__file__).resolve().parent
ALLOWED=[(p,r) for p in range(8) for r in range(4) if p%4!=r]
HORIZON=12


def value(rng,r):
    return rng.randrange(16,20) if r==0 else rng.randrange(8)


def label(turns,p,r):
    reports={}
    for a,n,b,v in turns:
        if (n,b)!=(p,r):continue
        if a<2:reports[a]=v
        elif a<4:reports.pop(a-2,None)
    active=set(reports.values())
    return 20 if not active else next(iter(active)) if len(active)==1 else 21


def example(rng,expanded=True):
    key=p,r=rng.choice(ALLOWED)
    a=rng.randrange(2)
    b=1-a
    i=value(rng,r)
    j=value(rng,r)
    while i==j:j=value(rng,r)
    # Randomly interleave these ordered reports with unrelated writes,
    # suggestions and questions, some naming the actual query target.
    tracks=[[],[(a,i),(a+2,20)],[(a,i)],[(a,i),(a,j)],
            [(a,i),(b,i)],[(a,i),(b,j)],[(a,i),(b,j),(a+2,20)],
            [(b,j),(a,i),(a,j)],[(a,i),(b,i),(b,j)],[(a,i),(a,j),(a,i)]]
    if expanded:
        tracks.extend([[(a,i),(b,j),(b+2,20)], [(a,i),(a+2,20),(b,j)],
                       [(a,i),(b,j),(a,i)], [(a,i),(b,j),(b,j)],
                       [(a,i),(b,j),(b+2,20),(a+2,20)],
                       [(a,i),(b,j),(a+2,20),(a,i)],
                       [(a,i),(b,j),(b,i)], [(a,i),(a,i),(a,j)],
                       [(a,i),(b+2,20)], [(a,i),(b,j),(b+2,20),(a,j)]])
    track=rng.choice(tracks)
    length=rng.randint(max(len(track),1),HORIZON)
    positions=iter(sorted(rng.sample(range(length),len(track))))
    timeline={t:(s,p,r,v) for t,(s,v) in zip(positions,track)}
    stream=[]
    for t in range(length):
        if t in timeline: stream.append(timeline[t]);continue
        if rng.random()<.5:
            s=rng.choice([0,0,0,1,1,1,2,3])
            n,c=rng.choice(ALLOWED)
            while (n,c)==key:n,c=rng.choice(ALLOWED)
        else:
            s=rng.randrange(4,8)
            n,c=key if rng.random()<.68 else rng.choice(ALLOWED)
        stream.append((s,n,c,20 if s in (2,3,5) else value(rng,c)))
    return [EMPTY]*(HORIZON-length)+stream+[(5,p,r,20)],label(stream,p,r)


def dataset(seed,n,expanded=True):
    rng=random.Random(seed)
    x,y=zip(*(example(rng,expanded) for _ in range(n)))
    return torch.tensor(x),torch.tensor(y)


def fingerprint(x,y):
    return hashlib.sha256(x.byte().numpy().tobytes()+y.byte().numpy().tobytes()).hexdigest()


def evidence(x):
    """Additional training targets only, for each speaker's latest value."""
    active=torch.full((len(x),2),20,dtype=torch.long)
    for t in x.unbind(1):
        here=(t[:,1:3]==x[:,-1,1:3]).all(-1)
        for s in range(2):
            active[here&(t[:,0]==s+2),s]=20
            use=here&(t[:,0]==s)
            active[use,s]=t[use,3]
    return F.one_hot(active,21)[...,:20].float()


def fit(opts,kind,seed,data,dev,device):
    torch.manual_seed(seed)
    net=Grid(kind).to(device)
    x,y=data
    xs,ys=[a.to(device).unflatten(0,(opts.steps,opts.batch)) for a in (x,y)]
    xb,yb=xs[0].clone(),ys[0].clone()
    targets=evidence(x).to(device).unflatten(0,(opts.steps,opts.batch))
    target=targets[0].clone()
    gpu=device.type=='cuda'
    capture=gpu and not opts.eager
    opt=torch.optim.AdamW(net.parameters(),lr=opts.lr,weight_decay=.001,capturable=capture,fused=gpu)
    def update():
        opt.zero_grad(set_to_none=True)
        logits,represented=net(xb,expose=True)
        loss=F.cross_entropy(logits,yb)
        if opts.aux:
            loss=loss+opts.aux*(represented-target).square().sum(-1).mean()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
        opt.step()
        return loss.detach(),(logits.detach().argmax(1)==yb).float().mean()
    if gpu:
        torch.cuda.reset_peak_memory_stats(device)
        torch.cuda.synchronize()
    start=time.perf_counter()
    graph=None
    trace=[]
    for i in range(opts.steps):
        xb.copy_(xs[i])
        yb.copy_(ys[i])
        target.copy_(targets[i])
        if i==5 and capture:
            graph=torch.cuda.CUDAGraph()
            with torch.cuda.graph(graph,stream=torch.cuda.current_stream()):
                result=update()
        if graph is not None:graph.replay()
        else:result=update()
        if i==0 or (i+1)%100==0 or i+1==opts.steps:
            trace.append([i+1,*map(float,result)])
    assert int(opt.state[next(net.parameters())]['step'].item())==opts.steps
    secs=time.perf_counter()-start
    peak=torch.cuda.max_memory_allocated(device) if gpu else 0
    net.eval()
    with torch.no_grad():
        dx,dy=dev
        z=torch.cat([net(b.to(device)).cpu() for b in dx.split(64)])
        valid=(z.argmax(-1)==dy)
        acc=float(valid.float().mean())
        by_class=[float(valid[dy==j].float().mean()) for j in (20,21)]
    log=dict(model=kind,seed=seed,options=vars(opts),train_digest=fingerprint(x,y),
             turns=int((x[:,:,0]!=8).sum()),params=sum(p.numel() for p in net.parameters()),
             seconds=secs,peak=peak,trace=trace,dev=acc,unknown=by_class[0],conflict=by_class[1],
             gates=net.gates().detach().tolist(),torch=str(torch.__version__),
             hardware=torch.cuda.get_device_name(device) if gpu else 'cpu')
    stem=ROOT/opts.out/kind/f'seed-{seed}'
    stem.parent.mkdir(parents=True,exist_ok=True)
    torch.save({k:v.cpu() for k,v in net.state_dict().items()},stem.with_suffix('.pt'))
    stem.with_suffix('.json').write_text(json.dumps(log,indent=2,allow_nan=False)+'\n')
    print(kind,seed,round(secs,2),'dev',acc,'unknown, conflict',by_class,flush=True)


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    ap.add_argument('--models',default='main')
    ap.add_argument('--seeds',default='1,2,3,4,5')
    ap.add_argument('--batch',type=int,default=32)
    ap.add_argument('--steps',type=int,default=600)
    ap.add_argument('--lr',type=float,default=.012)
    ap.add_argument('--aux',type=float,default=2.)
    ap.add_argument('--out',default='runs')
    ap.add_argument('--eager',action='store_true')
    ap.add_argument('--initial',dest='expanded',action='store_false')
    opts=ap.parse_args()
    if 'answer' in opts.models.split(',') and opts.aux!=0:
        ap.error("Use --aux 0 with the answer-only control.")
    torch.set_num_threads(2)
    device=torch.device(opts.device)
    if device.type=='cuda':
        torch.cuda.set_device(device)
        torch.cuda.set_stream(torch.cuda.Stream(device=device))
    dev=dataset(88001,1024,opts.expanded)
    for seed in map(int,opts.seeds.split(',')):
        data=dataset(34000+seed,opts.steps*opts.batch,opts.expanded)
        for model in opts.models.split(','):
            if model not in VARIANTS:ap.error('Unknown model')
            if (ROOT/opts.out/model/f'seed-{seed}.pt').exists():ap.error('Choose a fresh output directory')
            fit(opts,model,seed,data,dev,device)
