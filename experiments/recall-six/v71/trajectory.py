"""Read-only learning curve, independent of checkpoint selection.
Consume the rolling checkpoint as soon as a selected boundary has been saved.
"""
import sys,os,json,math,time,shutil
from pathlib import Path
import torch
from guard import ROOT,digest,dump,stream
from train66 import Wide,start,pack,export,COUNT
from language66 import Large,score
def evaluate(folder,d,device):
    spec=json.loads((folder/'writer.json').read_text())
    model=Large(device,folder/'recall.bin',spec['sha256'])
    groups={}
    for x,y,g in stream(d/'data/dev.jsonl'):
        if g.startswith('local.'):g='dialogue'
        if g not in ['dialogue','prose.fineweb','prose.cosmo','intent','entity','story']:continue
        groups.setdefault(g,[]).append((x,y))
    report={}
    for label,rows in groups.items():
        s=score(model,rows)
        n=sum(x['tokens'] for x in s)
        loss=sum(x['loss'] for x in s)/n
        report[label]=dict(n=len(rows),tokens=n,ppl=math.exp(loss),loss=loss,hits=sum(x['hits'] for x in s))
    return dict(scores=report,model=spec['sha256'])
@torch.no_grad()
def read_snapshot(cp,out,recipe,device):
    # Load on CPU without leaving the original file mapped during the next save.
    state=torch.load(cp,map_location='cpu',weights_only=True)
    assert state['recipe']==recipe
    n=state['pos'];tokens=state['seen']
    root=out/('step-'+str(n))
    root.mkdir(exist_ok=False)
    net=Wide().to(device)
    _,layers=start(net,'learned')
    net.load_state_dict(state['net'])
    del state
    pack(net,layers,'learned')
    export(net,root,dict(parameters=COUNT,experimental=True,recipe=recipe,selection=dict(step=n)),'trit-128')
    return n,tokens,root
def study(d,device):
    torch.set_num_threads(3);torch.manual_seed(0)
    torch.backends.cuda.matmul.allow_tf32=False
    torch.cuda.set_device(device)
    out=d/'trajectory'
    train=d/'train/learned'
    recipe=json.loads((train/'recipe.json').read_text())
    out.mkdir(exist_ok=True)
    def record(n,tokens,folder):
        dest=out/('measure-'+str(n)+'.json')
        if dest.exists():return
        torch.cuda.empty_cache()
        result=evaluate(folder,d,device)
        dump(dest,dict(step=n,tokens=tokens,dev=digest(d/'data/dev.jsonl'),**result))
        print(n,tokens,{k:round(v['ppl'],4) for k,v in result['scores'].items()},flush=True)
    record(0,0,ROOT.parent/'v70')
    opened=out/'opening.pt'
    phase=d/'learned.log'
    recipeSteps=recipe['steps']
    from train71 import plan
    import numpy as np
    batches,proof=plan(np.load(d/'data/index.npy'),recipe['budget'])
    assert proof==recipe['order']
    opening=sum(phase==0 for phase,_,ids in batches)
    middle=opening+sum(phase==1 for phase,_,ids in batches)
    selected=[opening,2400,7200,12000,16800,21600,middle]
    print('Measuring',selected,recipeSteps,flush=True)
    # The last mixed-data checkpoint is also saved irrespective of its number.
    deadline=time.monotonic()+3*3600
    while time.monotonic()<deadline:
        log=[json.loads(s) for s in phase.read_text(encoding='utf-8-sig').splitlines() if s.startswith('{') and s.endswith('}') and '"step"' in s]
        if not log:time.sleep(5);continue
        for a,b in zip(log,log[1:]):
            if a['phase']==1 and b['phase']==2 and a['step'] not in selected:selected.append(a['step'])
        for step in selected:
            if log[-1]['step']<step or (out/('measure-'+str(step)+'.json')).exists():continue
            cp=opened if step==opening and opened.exists() else train/'state.pt'
            if not cp.exists():continue
            # Read after the atomic checkpoint rename. An earlier checkpoint is skipped.
            if (train/'state.pt.tmp').exists() or (step==log[-1]['step'] and time.time()-cp.stat().st_mtime>240):continue
            folder=out/('step-'+str(step))
            if folder.exists() and (folder/'writer.json').exists():
                record(step,next(r['tokens'] for r in log if r['step']==step),folder)
                continue
            with cp.open('rb') as f:
                brief=torch.load(f,map_location='meta',weights_only=True)
                actual=brief['pos']; del brief
            if actual<step:continue
            if actual>step:
                print('Checkpoint no longer available',step,flush=True)
                dump(out/('missed-'+str(step)+'.json'),dict(missed=step))
                selected=[z for z in selected if z!=step]
                continue
            n,count,folder=read_snapshot(cp,out,recipe,device)
            assert n==step
            record(n,count,folder)
        if (train/'writer.json').exists():
            time.sleep(2)
            record(recipeSteps,400000000,train)
            return
        time.sleep(18)
    raise TimeoutError('No final export')
if __name__=='__main__':study(Path(sys.argv[1]),sys.argv[2])
