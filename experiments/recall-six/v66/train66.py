"""Recall 6.6. Matched fixed-grid and gradual, learned-scale training."""
from pathlib import Path
import argparse,json,time,math,sys,random,hashlib
from collections import defaultdict
import torch
import torch.nn.functional as F
from corpus import HERE,SEED,digest,dump,stream
from fit import make_teacher,tensors,save,TOKEN
from large import Wide,Projection,COUNT,load_training,enable_ternary,export

PARENT='f13826c406ac662b47ce9be4aa4d98908aba33d788b62d2b758ad769800c840b'
class Grid(torch.autograd.Function):
    # The latent tensor receives a straight-through gradient. Step sizes
    # receive the derivative of the scaled grid under the same estimator.
    @staticmethod
    def forward(ctx,w,base,logarithm,mix):
        ctx.mix=mix
        s=base*logarithm.exp()
        z=w.view(-1,128)
        q=(z/s).round_().clamp_(-1,1)
        ctx.save_for_backward(w,s)
        return z.lerp(q.mul_(s),mix).view_as(w)
    @staticmethod
    def backward(ctx,g):
        w,s=ctx.saved_tensors
        # Sum over each quantization block. For saturated values only
        # the explicit scale contributes. Normalize by sqrt(group size).
        v=w.view(-1,128)/s
        h=v.round().clamp_(-1,1).sub_(torch.where(v.abs()<1,v,0.))
        d=(h*g.reshape(-1,128)).sum(1,keepdim=True)*s*(ctx.mix/math.sqrt(128))
        return g,None,d,None

class Learned(Projection):
    def forward(self,x):return F.linear(x,Grid.apply(self.weight,self.scale,self.log_scale,self.blend))

def schedule(f):
    # Smooth interpolation, followed by two fifths fully ternary.
    u=min(1.,max(0.,(f-.025)/.575))
    return u*u*(3.-2.*u)
def start(net,arm):
    base=list(net.parameters())
    enable_ternary(net)
    layers=[p for p in net.modules() if isinstance(p,Projection)]
    if arm=='learned':
        for m in layers:
            m.__class__=Learned
            m.log_scale=torch.nn.Parameter(torch.zeros_like(m.scale))
    return base,layers
def pack(net,layers,arm):
    stats=dict(groups=sum(m.scale.numel() for m in layers))
    if arm=='learned':
        with torch.no_grad():
            changes=torch.cat([m.log_scale.detach().flatten().cpu() for m in layers])
            ratios=changes.exp()
            stats.update(changed=int((changes!=0).sum()),meanAbsRelative=float((ratios-1).abs().mean()),
                ratioPercentiles=torch.quantile(ratios,torch.tensor([0.,.05,.5,.95,1.])).tolist())
            for m in layers:
                m.scale.mul_(m.log_scale.exp())
                del m.log_scale
                m.__class__=Projection
                m.blend=1.
    assert sum(p.numel() for p in net.parameters())==COUNT
    return stats
def plan(rows,seed):
    rng=random.Random(seed)
    pools=defaultdict(list)
    for j,(x,y,g) in enumerate(rows):
        category='old' if g=='old' else 'prose' if g.startswith('prose.') else 'chat' if g.startswith('local.') else 'new'
        pools[category].append(j)
    result=[]
    for category,ids in pools.items():
        rng.shuffle(ids);ids.sort(key=lambda j:(len(rows[j][0])+len(rows[j][1]))//8)
        first=0
        while first<len(ids):
            width=sum(map(len,rows[ids[first]][:2]))
            size=112 if width<116 else 80
            block=ids[first:first+size]
            result.append((category,block));first+=size
    rng.shuffle(result)
    return result
def batch_hash(rows,block):
    return hashlib.sha256(json.dumps([rows[i] for i in block],separators=(',',':')).encode()).hexdigest()
def run(a):
    t0=time.monotonic(); torch.set_num_threads(5)
    torch.manual_seed(a.seed);torch.backends.cuda.matmul.allow_tf32=False
    device=torch.device(a.device);cuda=device.type=='cuda'
    if cuda:torch.cuda.set_device(device)
    root=a.out
    if (root/'writer.json').exists():raise FileExistsError('Completed run. Select another output.')
    root.mkdir(parents=True,exist_ok=a.resume)
    assert digest(a.base/'recall.bin')==PARENT
    meta=json.loads((a.data/'data.json').read_text(encoding='utf8'))
    assert meta['generator']==digest(HERE/'corpus.py')
    assert digest(a.data/'train.jsonl')==meta['train']['sha256']
    rows=list(stream(a.data/'train.jsonl'))
    order=plan(rows,a.seed)
    total=len(order)
    if a.steps:total=min(total,a.steps)
    teacher=make_teacher(device)
    net=Wide().to(device)
    load_training(net,a.base)
    base,layers=start(net,a.arm)
    lr,scale_lr=a.lr,a.scale_lr
    params=[dict(params=base,lr=lr,weight_decay=.025)]
    if a.arm=='learned':
        params.append(dict(params=[m.log_scale for m in layers],lr=scale_lr,weight_decay=0.))
    opt=torch.optim.AdamW(params,betas=(.9,.95),eps=1e-8,fused=cuda)
    recipe=dict(base=PARENT,tokenizer=TOKEN,seed=a.seed,smoke=bool(a.steps or meta['smoke']),arm=a.arm,steps=total,
        trainData=meta,rate=lr,scaleRate=scale_lr if a.arm=='learned' else 0,
        group=128,anneal=a.arm=='learned',batch=[80,112],kd=.85,temperature=2.,
        hardware=torch.cuda.get_device_name(device) if cuda else 'CPU',device=str(device),torch=str(torch.__version__),
        precision='bf16 autocast, fp32 parameters and scales' if cuda else 'fp32',
        python=sys.version.split()[0],source={f:digest(HERE/f) for f in ['train66.py','corpus.py','../v65/large.py','../v65/fit.py','../v65/data65.py','../v64/lessons64.py','../v64/adapt.py']})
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
        if a.arm=='learned':
            mix=schedule(f)
            opt.param_groups[1]['lr']=scale_lr*rate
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
        if a.arm=='learned':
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
    scales=pack(net,layers,a.arm)
    print('scales',scales,flush=True)
    summary=dict(parameters=COUNT,experimental=True,selection=dict(arm=a.arm,step=total),recipe=recipe,
                 progress=log,scales=scales,seconds=time.monotonic()-t0)
    export(net,root,summary,'trit-128')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('base','out','data'):p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('--device',default='cpu');p.add_argument('--arm',choices=['learned','static'],required=True)
    p.add_argument('--seed',type=int,default=SEED);p.add_argument('--lr',type=float,default=1.6e-5)
    p.add_argument('--scale-lr',type=float,default=.0014)
    p.add_argument('--steps',type=int,default=0);p.add_argument('--pause',type=int)
    p.add_argument('--resume',action='store_true')
    run(p.parse_args())
