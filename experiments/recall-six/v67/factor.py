"""Two missing cells of the 6.6 factorial. Reuse the identical training primitives."""
from pathlib import Path
import sys,argparse,json,time,math,torch
import torch.nn.functional as F
from collections import defaultdict
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'v66'))
from train66 import (PARENT,Wide,load_training,start,pack,plan,schedule,batch_hash,
                     make_teacher,save,tensors,export,COUNT,TOKEN,SEED)
from corpus import digest,dump,stream
def run(a):
    learn=a.arm=='scale'
    gradual=a.arm=='ramp'
    grid='learned' if learn else 'static'
    t0=time.monotonic(); torch.set_num_threads(5)
    torch.manual_seed(a.seed);torch.backends.cuda.matmul.allow_tf32=False
    device=torch.device(a.device);cuda=device.type=='cuda'
    if cuda:torch.cuda.set_device(device)
    root=a.out
    if (root/'writer.json').exists():raise FileExistsError('Completed run. Select another output.')
    root.mkdir(parents=True,exist_ok=a.resume)
    assert digest(a.base/'recall.bin')==PARENT
    meta=json.loads((a.data/'data.json').read_text(encoding='utf8'))
    assert meta['generator']==digest(HERE.parent/'v66/corpus.py')
    assert digest(a.data/'train.jsonl')==meta['train']['sha256']
    origin=json.loads((a.reference/'recipe.json').read_text())
    assert a.seed==origin['seed']==SEED
    assert origin['trainData']==meta and not meta['smoke']
    assert a.lr==origin['rate'] and a.scale_lr==origin['scaleRate']
    for k,h in origin['source'].items():assert digest(HERE.parent/'v66'/k)==h
    rows=list(stream(a.data/'train.jsonl'))
    order=plan(rows,a.seed)
    total=len(order)
    assert total==origin['steps']
    if a.steps:total=min(total,a.steps)
    teacher=make_teacher(device)
    net=Wide().to(device)
    load_training(net,a.base)
    base,layers=start(net,grid)
    lr,scale_lr=a.lr,a.scale_lr
    params=[dict(params=base,lr=lr,weight_decay=.025)]
    if learn:
        params.append(dict(params=[m.log_scale for m in layers],lr=scale_lr,weight_decay=0.))
    opt=torch.optim.AdamW(params,betas=(.9,.95),eps=1e-8,fused=cuda)
    recipe=dict(base=PARENT,tokenizer=TOKEN,seed=a.seed,smoke=bool(a.steps or meta['smoke']),arm=a.arm,steps=total,
        trainData=meta,rate=lr,scaleRate=scale_lr if learn else 0,
        group=128,anneal=gradual,batch=[80,112],kd=.85,temperature=2.,
        hardware=torch.cuda.get_device_name(device) if cuda else 'CPU',device=str(device),torch=str(torch.__version__),
        precision='bf16 autocast, fp32 parameters and scales' if cuda else 'fp32',
        python=sys.version.split()[0],source={f:digest(HERE/f) for f in ['factor.py','../v66/train66.py','../v66/corpus.py','../v65/large.py','../v65/fit.py','../v65/data65.py','../v64/lessons64.py','../v64/adapt.py']})
    cp=root/'state.pt';pos=0;log=[];acc=defaultdict(lambda:[0.,0])
    if a.resume:
        state=torch.load(cp,map_location='cpu',weights_only=True)
        assert state['recipe']==recipe
        net.load_state_dict(state['net']);opt.load_state_dict(state['opt'])
        pos=state['pos'];log=state['log'];acc.update(state['acc'])
        assert state['next']==batch_hash(rows,order[pos][1])
        torch.set_rng_state(state['rng'])
        if cuda:torch.cuda.set_rng_state(state['cuda'],device)
        print('Resumed',pos,state['next'],flush=True)
        del state
    dump(root/'recipe.json',recipe)
    print('start',a.arm,total,'updates',len(rows),'rows',recipe['hardware'],flush=True)
    net.train()
    for i in range(pos,total):
        f=(i+1)/total
        rate=min(1.,f/.05)*(.56+.44*math.cos(math.pi*f))
        opt.param_groups[0]['lr']=lr*rate
        mix=schedule(f) if gradual else 1.
        if learn:opt.param_groups[1]['lr']=scale_lr*rate
        for m in layers:m.blend=mix
        category,ids=order[i]
        opt.zero_grad(set_to_none=True)
        x,b,t,y=tensors(rows,ids,device)
        with torch.autocast(device.type,dtype=torch.bfloat16,enabled=cuda):
            z=net(x,b,t);loss=ce=F.cross_entropy(z,y)
            if category=='old':
                with torch.no_grad():target=F.softmax(teacher(x,b,t).float()/2,-1)
                kl=F.kl_div(F.log_softmax(z.float()/2,-1),target,reduction='batchmean')*4
                loss=.15*ce+.85*kl
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        if learn:
            with torch.no_grad():torch._foreach_clamp_min_([m.log_scale for m in layers],-.35);torch._foreach_clamp_max_([m.log_scale for m in layers],.35)
        acc[category][0]+=ce.item()*len(y);acc[category][1]+=len(y)
        pos=i+1
        if pos%100==0 or pos in (1,10,total):
            rec=dict(step=pos,total=total,mix=round(mix,5),seconds=round(time.monotonic()-t0,1),
                peakMiB=int(torch.cuda.max_memory_allocated(device)/1048576) if cuda else 0,
                cumulativeNLL={k:round(s/n,5) for k,(s,n) in acc.items()})
            log.append(rec);print(json.dumps(rec),flush=True)
        if pos<total and ((pos%800==0 and total-pos>150) or pos==a.pause):
            save(dict(net=net.state_dict(),opt=opt.state_dict(),recipe=recipe,pos=pos,log=log,acc=dict(acc),
                next=batch_hash(rows,order[pos][1]),rng=torch.get_rng_state(),cuda=torch.cuda.get_rng_state(device) if cuda else None),cp)
            if pos==a.pause:return
    if not a.steps:assert sum(n for s,n in acc.values())==meta['train']['supervised']
    scales=pack(net,layers,grid)
    print('scales',scales,flush=True)
    summary=dict(parameters=COUNT,experimental=True,selection=dict(arm=a.arm,step=total),recipe=recipe,
                 progress=log,scales=scales,seconds=time.monotonic()-t0)
    export(net,root,summary,'trit-128')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('base','out','data','reference'):p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('--device',default='cpu');p.add_argument('--arm',choices=['scale','ramp'],required=True)
    p.add_argument('--seed',type=int,default=SEED);p.add_argument('--lr',type=float,default=1.6e-5)
    p.add_argument('--scale-lr',type=float,default=.0014)
    p.add_argument('--steps',type=int,default=0);p.add_argument('--pause',type=int)
    p.add_argument('--resume',action='store_true')
    run(p.parse_args())
