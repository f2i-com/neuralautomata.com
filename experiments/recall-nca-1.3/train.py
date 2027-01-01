"""Short identical minibatch streams. Only the last queried colour is supervised."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import time
import torch
from torch.nn import functional as F
from model import Grid, VARIANTS, BLANK, LIKES

ROOT=Path(__file__).resolve().parent


def examples(seed,count):
    rng=random.Random(41000+seed)
    xs,ys=[],[]
    for _ in range(count):
        size=rng.randint(1,4)
        people=rng.sample(range(6),size)
        while 0 in people and 1 in people:
            people=rng.sample(range(6),size)
        # Interleave new facts with revisions of earlier statements.
        order=people[:]
        for i in range(rng.randint(0,2)):
            pos=rng.randrange(1,len(order)+1)
            order.insert(pos,rng.choice(order[:pos]))
        truth={}
        stream=[]
        for person in order:
            c=rng.randrange(4)
            if truth.get(person)==c:
                c=(c+rng.randrange(1,4))%4
            truth[person]=c
            stream.extend((person,LIKES,16+c))
        q=rng.choice(people)
        stream.extend([BLANK]*rng.choice([0,0,1,2,4])+[q,LIKES])
        xs.append([BLANK]*(24-len(stream))+stream)
        ys.append(truth[q])
    return torch.tensor(xs),torch.tensor(ys)


def run(args,kind,seed,device,train):
    torch.manual_seed(seed)
    if kind=='bits':
        from previous import Prior
        net=Prior().to(device)
    else:
        net=Grid(kind).to(device)
    x,y=train
    digest=hashlib.sha256(torch.cat([x,y[:,None]],1).byte().numpy().tobytes()).hexdigest()
    xs,ys=[v.to(device).unflatten(0,(args.updates,args.batch)) for v in train]
    if kind in ('rehearsal','clipped','sparse'):
        # For a new training condition, ask the same question 0..3 extra
        # times before the final answer. Never supply the answers as tokens.
        reps=torch.arange(args.batch,device=device).remainder(4)[None,:,None]
        parts=[]
        for repeat in range(3):
            question=F.pad(xs[:,:,-2:],(0,1),value=BLANK)
            parts.append(torch.where(reps>repeat,question,BLANK))
        xs=torch.cat([xs[:,:,:-2],*parts,xs[:,:,-2:]],-1)
    xb,yb=xs[0].clone(),ys[0].clone()
    keep=(torch.arange(args.batch,device=device)<args.batch//2).view(-1,1,1)
    gpu=device.type=='cuda'
    capture=gpu and not args.eager
    opt=torch.optim.AdamW(net.parameters(),lr=args.lr,weight_decay=.001,capturable=capture,fused=gpu)

    def update():
        opt.zero_grad(set_to_none=True)
        if kind=='retention':
            # Same statements, questions and targets as primary. In half the
            # rows allow six more ticks for propagation, then clear fast state.
            silent=xb.new_full((args.batch,6),BLANK)
            delayed=torch.cat([xb[:,:-2],silent,xb[:,-2:]],1)
            padded=torch.cat([silent,xb],1)
            z=net(torch.where(keep.squeeze(-1),padded,delayed),keep=keep)
        else:
            z=net(xb)
        loss=F.cross_entropy(z,yb)
        if kind=='sparse':
            # Charge the same small cost for opening a write or removal
            # gate for any of the six word features. No role labels.
            controls=net.controller(torch.eye(6,device=device))
            loss=loss+args.cost*F.hardsigmoid(controls[:,1:3]).mean()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
        opt.step()
        return loss.detach(),(z.detach().argmax(-1)==yb).float().mean()

    if gpu:
        torch.cuda.reset_peak_memory_stats(device)
        torch.cuda.synchronize()
    start=time.perf_counter()
    graph=None
    trace=[]
    for step in range(args.updates):
        xb.copy_(xs[step])
        yb.copy_(ys[step])
        if step==5 and capture:
            graph=torch.cuda.CUDAGraph()
            with torch.cuda.graph(graph,stream=torch.cuda.current_stream()):
                result=update()
        if graph is not None:
            graph.replay()
        else:
            result=update()
        if step==0 or (step+1)%50==0 or step+1==args.updates:
            trace.append([step+1,*[float(v) for v in result]])
    assert int(opt.state[next(net.parameters())]['step'].item())==args.updates
    seconds=time.perf_counter()-start
    peak=torch.cuda.max_memory_allocated(device) if gpu else None
    with torch.no_grad():
        xt,yt=examples(71000+seed,512)
        z=torch.cat([net(u.to(device)).cpu() for u in xt.split(64)])
        acc=float((z.argmax(-1)==yt).float().mean())
    info=dict(model=kind,seed=seed,options=vars(args),torch=str(torch.__version__),
              params=sum(p.numel() for p in net.parameters()),train_sha256=digest,
              words=int((xs!=BLANK).sum()),seconds=seconds,peak=peak,trace=trace,
              development=acc,hardware=torch.cuda.get_device_name(device) if gpu else 'CPU')
    folder=ROOT/args.out/kind
    folder.mkdir(parents=True,exist_ok=True)
    stem=folder/f'seed-{seed}'
    assert not stem.with_suffix('.pt').exists() and not stem.with_suffix('.json').exists()
    torch.save({k:v.cpu() for k,v in net.state_dict().items()},stem.with_suffix('.pt'))
    stem.with_suffix('.json').write_text(json.dumps(info,indent=2,allow_nan=False)+'\n')
    print(kind,seed,round(seconds,2),'dev',round(acc,5),'final step',trace[-1],flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--models',default='primary')
    p.add_argument('--seeds',default='1,2,3,4,5')
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--eager',action='store_true')
    p.add_argument('--updates',type=int,default=600)
    p.add_argument('--batch',type=int,default=32)
    p.add_argument('--lr',type=float,default=.02)
    p.add_argument('--cost',type=float,default=.015)
    p.add_argument('--out',default='runs')
    args=p.parse_args()
    torch.set_num_threads(2)
    device=torch.device(args.device)
    if device.type=='cuda':
        torch.cuda.set_device(device)
        torch.cuda.set_stream(torch.cuda.Stream(device=device))
    for seed in map(int,args.seeds.split(',')):
        stream=examples(seed,args.updates*args.batch)
        for model in args.models.split(','):
            if model not in VARIANTS+('bits',):p.error('unknown variant')
            if (ROOT/args.out/model/f'seed-{seed}.pt').exists():p.error('Choose a new output folder')
            run(args,model,seed,device,stream)
