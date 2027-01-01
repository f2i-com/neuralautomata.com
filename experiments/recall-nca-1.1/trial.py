"""Matched training on the 1.0 split or the disjoint name-pair split."""
from dataclasses import asdict
from pathlib import Path
import argparse
import json
import time
import torch
from torch.nn import functional as F
from corner import Config, Corner, cases, metrics

ROOT = Path(__file__).resolve().parent
VARIANTS = {"single": (33,1,False), "multi": (23,3,False),
            "dual1": (19,1,True), "dual": (13,3,True)}


def tensors(test, split, device):
    return tuple(t.to(device) for t in cases(test,split))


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
        logits = model(x[index], gap=gap, interrupt=lesion if args.interrupt and gap>=6 else None,
                       no_state_links=args.relay_only)
        loss = F.cross_entropy(logits,y[index])
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
        opt.step()
        return loss.detach()

    keep = (torch.arange(len(index),device=x.device)<len(index)//2).view(-1,1,1)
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


@torch.no_grad()
def evaluate(model, train, test, args):
    data = {}
    def score(name, dataset=test, gap=args.gap, **kw):
        x,y = dataset
        if args.relay_only:
            kw["no_state_links"] = True
        logits = model(x,gap=gap,**kw)
        data[name] = metrics(logits.cpu(),x.cpu(),y.cpu())
    score("test")
    score("train",train)
    score("cut",cut=True)
    score("no_signal", no_signal=True)
    score("only_signal", no_state_links=True)
    score("uniform", uniform=True)
    score("short", blanks=4)
    if model.cfg.dual:
        score("no_memory", no_memory=True)
    for gap in (0,6,12,24):
        if gap!=args.gap:
            score(f"gap{gap}",gap=gap)
        if gap>=6:
            score(f"clear{gap}",gap=gap,interrupt=reset_fast)
    return data


def run(args, folder, name, seed, device):
    torch.manual_seed(seed)
    width,rules,dual = VARIANTS[name]
    cfg = Config(width=args.width or width,rules=rules,dual=dual,transport=args.transport,
                 split_sources=args.split_sources)
    model = Corner(cfg).to(device)
    train, test = [tensors(t,args.split,device) for t in (False,True)]
    rng = torch.Generator().manual_seed(2000+seed)
    ids = torch.randint(len(train[0]), (args.updates,64),generator=rng).to(device)
    gpu = device.type == "cuda"
    capture = gpu and not args.eager
    opt = torch.optim.AdamW(model.parameters(),lr=args.lr,weight_decay=.001,capturable=capture,fused=gpu)
    if gpu:
        torch.cuda.reset_peak_memory_stats(device)
        torch.cuda.synchronize()
    start = time.perf_counter()
    schedule = [(args.gap, args.updates)]
    if args.ramp:
        schedule = [(0,600),(2,200),(4,200),(6,200)]
    trace, offset = [], 0
    for gap, count in schedule:
        trace.extend(fit(model,train,ids[offset:offset+count],opt,args,capture,gap,offset))
        offset += count
    elapsed = time.perf_counter()-start
    peak = torch.cuda.max_memory_allocated(device) if gpu else None
    results = evaluate(model.eval(),train,test,args)
    record = dict(model=name,seed=seed,params=sum(p.numel() for p in model.parameters()),
                  config=asdict(cfg),options=vars(args),torch=str(torch.__version__),
                  hardware=torch.cuda.get_device_name(device) if gpu else "CPU",
                  seconds=elapsed,peak_allocated=peak,trace=trace,scores=results)
    stem = folder/f"{name}-{seed}"
    torch.save({k:t.cpu() for k,t in model.state_dict().items()},stem.with_suffix(".pt"))
    stem.with_suffix(".json").write_text(json.dumps(record,indent=2,allow_nan=False)+"\n")
    print(args.out, name, seed, round(elapsed,2), {k:round(results[k]["accuracy"],3)
          for k in ("test","train","cut","no_signal","only_signal","uniform","gap12","clear6") if k in results},
          'paired', round(results['test']['paired'],3), flush=True)


def load_model(group, name, seed, device="cpu"):
    stem = ROOT/"runs"/group/f"{name}-{seed}"
    info = json.loads(stem.with_suffix(".json").read_text())
    model = Corner(Config(**info["config"]))
    model.load_state_dict(torch.load(stem.with_suffix(".pt"), weights_only=True,map_location="cpu"))
    return model.eval().to(device), info


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out",required=True)
    p.add_argument("--device",default="cuda:0" if torch.cuda.is_available() else "cpu")
    p.add_argument("--updates",type=int,default=1200)
    p.add_argument("--seeds",default="1,2,3")
    p.add_argument("--models",default="single,multi,dual1,dual")
    p.add_argument("--gap",type=int,default=0,help="Silent ticks between facts and question")
    p.add_argument("--interrupt",action="store_true")
    p.add_argument("--ramp",action="store_true",help="Gradually increase gap from 0 to 6")
    p.add_argument("--relay-only",action="store_true",help="Signal wire only; no state messages")
    p.add_argument("--eager",action="store_true")
    p.add_argument("--split-sources",action="store_true",help="Facts enter opposite edges, query enters top left")
    p.add_argument("--split",choices=["pilot","names"],default="pilot")
    p.add_argument("--transport",choices=["residual","fixed","none"],default="residual")
    p.add_argument("--width",type=int)
    p.add_argument("--lr",type=float,default=.008)
    args = p.parse_args()
    if args.ramp and (args.gap != 6 or args.updates != 1200):
        p.error("Use --gap 6 --updates 1200 with --ramp")
    if args.relay_only and args.transport != "fixed":
        p.error("Use --transport fixed with --relay-only")
    models = list(dict.fromkeys(args.models.split(',')))
    if set(models)-set(VARIANTS) or args.gap<0 or args.updates<1 or (args.interrupt and args.gap<6):
        p.error("Invalid training configuration. Interruptions require gap >= 6.")
    if Path(args.out).name != args.out or args.out in ('.','..'):
        p.error('Choose a new output name')
    folder = ROOT/'runs'/args.out
    folder.mkdir(parents=True,exist_ok=False)
    device = torch.device(args.device)
    torch.set_num_threads(2)
    if device.type=='cuda':
        torch.cuda.set_device(device)
        torch.cuda.set_stream(torch.cuda.Stream(device=device))
    for seed in dict.fromkeys(map(int,args.seeds.split(','))):
        for name in models:
            run(args,folder,name,seed,device)


if __name__ == '__main__':
    main()
