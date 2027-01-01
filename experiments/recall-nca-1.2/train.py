"""Short 1.2 runs, using the 1.1 dual grid and its optimisation schedule."""
import argparse
import hashlib
import json
from pathlib import Path
import time
from collections import defaultdict

import torch
from torch.nn import functional as F

from binding import Binding, MODELS, data

ROOT = Path(__file__).resolve().parent


def fit(model, xy, ids, opt, args, capture, gap, offset):
    x, y = xy
    index = ids[0].clone()
    def update():
        opt.zero_grad(set_to_none=True)
        def lesion(state):
            h,m,s = state
            # Interrupt communication after the fact stream has crossed the
            # grid. The second half must carry the episode via slow cells.
            return h*keep, m, s*keep
        logits = model(x[index], gap=gap, interrupt=lesion if args.interrupt and gap>=6 else None)
        loss = F.cross_entropy(logits,y[index])
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
        opt.step()
        return loss.detach()

    keep = (torch.arange(len(index),device=x.device)<len(index)//2).view(-1,1,1)
    if model.shared:
        keep = keep.repeat_interleave(model.alphabet.size(1),0)
    trace = []
    graph = None
    for i, sample in enumerate(ids):
        index.copy_(sample)
        if i == 5 and capture:
            graph = torch.cuda.CUDAGraph()
            with torch.cuda.graph(graph,stream=torch.cuda.current_stream()):
                graphloss = update()
        if graph is None:
            loss = update()
        else:
            graph.replay()
            loss = graphloss
        if i==0 or (i+1)%100==0 or i+1==len(ids):
            trace.append((offset+i+1,loss.clone()))
    assert int(opt.state[next(model.parameters())]['step'].item()) == offset+len(ids)
    return [(i,float(y)) for i,y in trace]


def reset_fast(state):
    h,m,s = state
    return torch.zeros_like(h),m,torch.zeros_like(s)


def score(z,x,y):
    z = z.cpu()
    ok = z.argmax(-1).eq(y)
    groups = [defaultdict(list) for _ in range(3)]
    for (a,_,c,b,_,d,_,_), success in zip(x.tolist(),ok.tolist()):
        if c == d:
            continue
        u,v = sorted((c,d))
        for g,key in zip(groups,[(a,b,c,d),(a,b,u,v),(min(a,b),max(a,b),u,v)]):
            g[key].append(success)
    out = dict(correct=int(ok.sum()),total=len(x),accuracy=float(ok.double().mean()),
               nll=float(F.cross_entropy(z,y)))
    for k,g,n in zip(('pairs','four','eight'),groups,(2,4,8)):
        assert all(len(v)==n for v in g.values())
        out[k] = sum(all(v) for v in g.values())
        out[k+'_total'] = len(g)
    return out


@torch.no_grad()
def evaluate(model,train,test,device,args):
    def check(xy,**kw):
        x,y = xy
        z = torch.cat([model(t.to(device),**kw).cpu() for t in x.split(96)])
        return score(z,x,y)
    gap = 6 if args.interrupt else 0
    results = dict(test=check(test,gap=gap),train=check(train,gap=gap),
                   cut=check(test,cut=True,gap=gap), immediate=check(test),
                   clear6=check(test,gap=6,interrupt=reset_fast))
    return results


def train_hash(x,y):
    return hashlib.sha256(bytes(v for row in sorted(
        a+[b] for a,b in zip(x.tolist(),y.tolist())) for v in row)).hexdigest()


def run(args,folder,kind,fold,seed,device):
    torch.manual_seed(seed)
    model = Binding(kind).to(device)
    train,test = (data(fold,t) for t in (False,True))
    gpu = device.type == 'cuda'
    xy = tuple(v.to(device) for v in train)
    rng = torch.Generator().manual_seed(2000+seed)
    ids = torch.randint(len(xy[0]), (args.updates,64),generator=rng).to(device)
    capture = gpu and not args.eager
    opt = torch.optim.AdamW(model.parameters(),lr=.008,weight_decay=.001,capturable=capture,fused=gpu)
    if gpu:
        torch.cuda.reset_peak_memory_stats(device)
        torch.cuda.synchronize()
    start = time.perf_counter()
    schedule = [(0,600),(2,200),(4,200),(6,200)] if args.interrupt else [(0,args.updates)]
    trace, offset = [], 0
    for gap, count in schedule:
        trace.extend(fit(model,xy,ids[offset:offset+count],opt,args,capture,gap,offset))
        offset += count
    elapsed = time.perf_counter()-start
    peak = torch.cuda.max_memory_allocated(device) if gpu else None
    results = evaluate(model.eval(),train,test,device,args)
    record = dict(model=kind,fold=fold,seed=seed,params=sum(p.numel() for p in model.parameters()),
                  options=vars(args),torch=str(torch.__version__),train_sha256=train_hash(*train),
                  hardware=torch.cuda.get_device_name(device) if gpu else 'CPU',
                  seconds=elapsed,peak_allocated=peak,trace=trace,scores=results)
    stem = folder/f'{kind}-f{fold}-s{seed}'
    torch.save({k:t.cpu() for k,t in model.state_dict().items()},stem.with_suffix('.pt'))
    stem.with_suffix('.json').write_text(json.dumps(record,indent=2,allow_nan=False)+'\n')
    print(stem.name, round(elapsed,2), {k:round(v['accuracy'],4) for k,v in results.items()},
          'eight',results['test']['eight'], flush=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--out',required=True,help='New results directory relative to experiment')
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--updates',type=int,default=1200)
    p.add_argument('--seeds',default='1,2,3')
    p.add_argument('--folds',default='0,1,2,3,4')
    p.add_argument('--models',default='baseline,dense,shared,varied')
    p.add_argument('--interrupt',action='store_true',help='Use the 1.1 delay + erasure curriculum')
    p.add_argument('--eager',action='store_true')
    args = p.parse_args()
    models = list(dict.fromkeys(args.models.split(',')))
    folds = list(dict.fromkeys(map(int,args.folds.split(','))))
    if set(models)-set(MODELS) or args.updates<1 or set(folds)-set(range(5)):
        p.error('Invalid training configuration')
    if args.interrupt and args.updates != 1200:
        p.error('Use 1,200 updates with the delay schedule.')
    folder = ROOT/args.out
    folder.mkdir(parents=True,exist_ok=False)
    device = torch.device(args.device)
    torch.set_num_threads(2)
    if device.type=='cuda':
        torch.cuda.set_device(device)
        torch.cuda.set_stream(torch.cuda.Stream(device=device))
    for seed in dict.fromkeys(map(int,args.seeds.split(','))):
        for fold in folds:
            for name in models:
                run(args,folder,name,fold,seed,device)


if __name__ == '__main__':
    main()
