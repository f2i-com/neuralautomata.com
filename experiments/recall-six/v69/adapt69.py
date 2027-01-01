"""Continue the verified 6.8 equivalent state on new conversations and old skills."""
import sys,time,math,json,argparse
from pathlib import Path
from collections import defaultdict
import torch
import torch.nn.functional as F
from curriculum import ROOT as HERE,SEED,digest,dump,stream
from recover import BASE as PARENT
from train66 import (Wide,start,pack,plan,batch_hash,make_teacher,save,tensors,export,COUNT,TOKEN)

def run(a):
    a.arm='learned'
    t0=time.monotonic(); torch.set_num_threads(5)
    torch.manual_seed(a.seed);torch.backends.cuda.matmul.allow_tf32=False
    device=torch.device(a.device);cuda=device.type=='cuda'
    if cuda:torch.cuda.set_device(device)
    root=a.out
    if (root/'writer.json').exists():raise FileExistsError('Completed run. Select another output.')
    root.mkdir(parents=True,exist_ok=a.resume)
    recovery=json.loads((a.verified/'verified.json').read_text())
    assert digest(HERE.parent/'v68/recall.bin')==recovery['base']==digest(a.base/'recall.bin')==PARENT
    assert digest(a.base/'latent.pt')==recovery['latent']
    assert digest(HERE/'recover.py')==recovery['source']
    assert digest(HERE.parent/'v66/train66.py')==recovery['trainer']
    meta=json.loads((a.data/'data.json').read_text(encoding='utf8'))
    assert meta['generator']==digest(HERE/'curriculum.py')
    assert digest(a.data/'train.jsonl')==meta['train']['sha256']
    assert meta['source']['lessons69.py']==digest(HERE/'lessons69.py')
    rows=list(stream(a.data/'train.jsonl'))
    order=plan(rows,a.seed)
    total=len(order)
    if a.steps:total=min(total,a.steps)
    teacher=make_teacher(device)
    net=Wide().to(device)
    base,layers=start(net,a.arm)
    net.load_state_dict(torch.load(a.base/'latent.pt',map_location='cpu',weights_only=True))
    # Fold learned scales into the base. Zero is now the 6.8 scale.
    with torch.no_grad():
        for m in layers:
            m.scale.mul_(m.log_scale.exp())
            m.log_scale.zero_()
            m.blend=1.
    lr,scale_lr=a.lr,a.scale_lr
    params=[dict(params=base,lr=lr,weight_decay=.025)]
    params.append(dict(params=[m.log_scale for m in layers],lr=scale_lr,weight_decay=0.))
    opt=torch.optim.AdamW(params,betas=(.9,.95),eps=1e-8,fused=cuda)
    recipe=dict(base=PARENT,tokenizer=TOKEN,seed=a.seed,smoke=bool(a.steps or meta['smoke']),arm=a.arm,steps=total,
        trainData=meta,rate=lr,scaleRate=scale_lr,recovery=recovery,
        group=128,anneal=False,batch=[80,112],kd=.85,temperature=2.,
        hardware=torch.cuda.get_device_name(device) if cuda else 'CPU',device=str(device),torch=str(torch.__version__),
        precision='bf16 autocast, fp32 parameters and scales' if cuda else 'fp32',
        python=sys.version.split()[0],source={f:digest(HERE/f) for f in ['curriculum.py','lessons69.py','collect.py','adapt69.py','recover.py','../v66/train66.py','../v66/corpus.py','../v65/large.py','../v65/fit.py','../v65/data65.py','../v64/lessons64.py','../v64/adapt.py']})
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
        mix=1.
        opt.param_groups[1]['lr']=scale_lr*rate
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
        with torch.no_grad():torch._foreach_clamp_min_([m.log_scale for m in layers],-.35);torch._foreach_clamp_max_([m.log_scale for m in layers],.35)
        acc[category][0]+=ce.item()*len(y);acc[category][1]+=len(y)
        pos=i+1
        if pos%100==0 or pos in (1,10,total):
            rec=dict(step=pos,total=total,mix=round(mix,5),seconds=round(time.monotonic()-t0,1),
                peakMiB=int(torch.cuda.max_memory_allocated(device)/1048576) if cuda else 0,
                cumulativeNLL={k:round(s/n,5) for k,(s,n) in acc.items()})
            log.append(rec);print(json.dumps(rec),flush=True)
        if pos<total and ((pos%400==0 and total-pos>150) or pos==a.pause):
            save(dict(net=net.state_dict(),opt=opt.state_dict(),recipe=recipe,pos=pos,log=log,acc=dict(acc),
                next=batch_hash(rows,order[pos][1]),rng=torch.get_rng_state(),cuda=torch.cuda.get_rng_state(device) if cuda else None),cp)
            if pos==a.pause:return
    if not a.steps:assert sum(n for s,n in acc.values())==meta['train']['supervised']
    # Preserve the final, pre-export latent weights for future local continuation.
    latent=root/'latent.pt'
    save(net.state_dict(),latent)
    scales=pack(net,layers,a.arm)
    scales['latentSHA256']=digest(latent)
    print('scales',scales,flush=True)
    summary=dict(parameters=COUNT,experimental=True,selection=dict(arm=a.arm,step=total),recipe=recipe,
                 progress=log,scales=scales,seconds=time.monotonic()-t0)
    export(net,root,summary,'trit-128')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('base','out','data','verified'):p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('--device',default='cpu')
    p.add_argument('--seed',type=int,default=SEED);p.add_argument('--lr',type=float,default=5.0e-6)
    p.add_argument('--scale-lr',type=float,default=.00035)
    p.add_argument('--steps',type=int,default=0);p.add_argument('--pause',type=int)
    p.add_argument('--resume',action='store_true')
    run(p.parse_args())
