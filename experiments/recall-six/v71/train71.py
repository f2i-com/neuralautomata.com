"""Recall 7.1. Hard-ternary continuation with a non-padding corpus-token ledger."""
import sys,time,math,json,argparse,hashlib
from pathlib import Path
from collections import defaultdict
import numpy as np
import torch
import torch.nn.functional as F
from guard import ROOT,SEED,digest,dump,HOLD
from train66 import Wide,start,pack,make_teacher,save,export,COUNT,TOKEN
PARENT='31ba0a125a9d12f6a804c665484a3bc9867c37c48470a372d8691327a789fba4'
NAMES=['prose','old','chat','other','sustained']
def plan(index,budget):
    rng=np.random.default_rng(SEED)
    order=[]
    for stage in range(3):
        phase=[]
        for group in range(5):
            ids=np.flatnonzero(index[:,3]==stage*5+group)
            rng.shuffle(ids)
            ids=ids[np.argsort(index[ids,1]//4,kind='stable')]
            off=0
            while off<len(ids):
                width=int(index[ids[off],1])
                n=min(192,max(8,budget//(width+6)))
                phase.append((stage,NAMES[group],ids[off:off+n]))
                off+=n
        rng.shuffle(phase)
        order+=phase
    # Every row exactly once. No extra tokens from overlapping windows.
    check=np.concatenate([a for _,_,a in order])
    assert np.array_equal(np.sort(check),np.arange(len(index)))
    return order,hashlib.sha256(check.astype('<u4').tobytes()).hexdigest()
def batch(idx,token,device):
    offset,width,nx=idx[:,:3].astype(np.int64).T
    j=np.arange(width.max()-1)
    mask=j[None,:]<width[:,None]-1
    values=token[np.where(mask,offset[:,None]+j[None,:],0)].astype('int32')
    values[~mask]=0
    row,pos=np.nonzero(mask&(j[None,:]>=nx[:,None]-1))
    target=token[offset[row]+pos+1].astype('int64')
    return [torch.from_numpy(x).to(device,non_blocking=True) for x in (values,row,pos,target)]
def run(a):
    root=a.out
    if (root/'writer.json').exists():raise FileExistsError('Completed run')
    root.mkdir(parents=True,exist_ok=a.resume)
    device=torch.device(a.device)
    torch.cuda.set_device(device);torch.set_num_threads(4)
    torch.manual_seed(SEED);torch.backends.cuda.matmul.allow_tf32=False
    info=json.loads((a.base/'writer.json').read_text())
    assert digest(a.base/'latent.pt')==info['scales']['latentSHA256']
    assert digest(ROOT.parent/'v70/recall.bin')==info['sha256']==digest(a.base/'recall.bin')==PARENT
    meta=json.loads((a.data/'data.json').read_text())
    assert meta['reserved']==HOLD and meta['generator']==digest(ROOT/'curriculum.py')
    for file in ('guard.py','sustain.py','lessons71.py','books.py','dedup.py','collect71.py','../v70/lessons70.py','../v69/collect.py'):
        assert digest(ROOT/file)==meta['source'][file]
    assert digest(a.data/'index.npy')==meta['source']['index'] and digest(a.data/'tokens.u16')==meta['source']['tokens']
    assert digest(a.data/'train.jsonl')==meta['train']['sha256']
    tokens=np.memmap(a.data/'tokens.u16',mode='r',dtype='<u2')
    ix=np.load(a.data/'index.npy',allow_pickle=False)
    assert np.all(ix[:,1]>ix[:,2]) and np.all(ix[:,2]>0) and ix[:,1].max()<=256
    assert ix[0,0]==0 and np.all(ix[:-1,0]+ix[:-1,1]==ix[1:,0])
    assert int(ix[:,1].sum())==len(tokens)==meta['train']['tokens']==400000000
    order,planHash=plan(ix,a.budget)
    total=len(order)
    teacher=make_teacher(device)
    net=Wide().to(device)
    base,layers=start(net,'learned')
    net.load_state_dict(torch.load(a.base/'latent.pt',weights_only=True,map_location='cpu'))
    with torch.no_grad():
        for m in layers:
            m.scale.mul_(m.log_scale.exp());m.log_scale.zero_();m.blend=1.
    params=[dict(params=base,lr=a.lr,weight_decay=.025),dict(params=[m.log_scale for m in layers],lr=a.scale_lr,weight_decay=0.)]
    opt=torch.optim.AdamW(params,betas=(.9,.95),eps=1.e-8,fused=True)
    source=['train71.py','guard.py','curriculum.py','sustain.py','lessons71.py','books.py','dedup.py','collect71.py','../v70/lessons70.py','../v69/collect.py',
            '../v66/train66.py','../v66/corpus.py','../v65/large.py','../v65/fit.py','../v65/data65.py','../v64/adapt.py']
    recipe=dict(base=PARENT,latentBase=info['scales']['latentSHA256'],tokenizer=TOKEN,seed=SEED,smoke=False,arm='learned',
                steps=total,trainData=meta,rate=a.lr,scaleRate=a.scale_lr,group=128,anneal=False,budget=a.budget,
                order=planHash,kd=.85,temperature=2.,hardware=torch.cuda.get_device_name(device),device=str(device),
                torch=str(torch.__version__),precision='bf16 autocast, fp32 parameters and scales',
                python=sys.version.split()[0],source={f:digest(ROOT/f) for f in source})
    cp=root/'state.pt'
    pos=seen=targets=elapsed=0
    log=[];acc=defaultdict(lambda:[0.,0])
    if a.resume:
        state=torch.load(cp,map_location='cpu',weights_only=True)
        assert state['recipe']==recipe
        net.load_state_dict(state['net']);opt.load_state_dict(state['opt'])
        pos=state['pos'];seen=state['seen'];targets=state['targets'];elapsed=state['elapsed']
        log=state['log'];acc.update(state['acc'])
        assert seen==sum(int(ix[ids,1].sum()) for _,_,ids in order[:pos])
        torch.set_rng_state(state['rng']);torch.cuda.set_rng_state(state['cuda'],device)
        del state
    print('Starting at',pos,'/',total,'updates',len(ix),'examples',recipe['hardware'],flush=True)
    dump(root/'recipe.json',recipe)
    net.train()
    t0=time.monotonic()
    for i in range(pos,total):
        phase,category,ids=order[i]
        f=(i+1)/total
        # Maintain a useful learning rate for the final dialogue phase.
        rate=min(1.,(i+1)/180)*(.72+.28*math.cos(math.pi*f))
        if f>.97:rate*=max(.18,(1.-f)/.03)
        opt.param_groups[0]['lr']=a.lr*rate
        opt.param_groups[1]['lr']=a.scale_lr*rate
        opt.zero_grad(set_to_none=True)
        part=ix[ids]
        x,b,t,y=batch(part,tokens,device)
        with torch.autocast(device.type,dtype=torch.bfloat16):
            logits=net(x,b,t);loss=ce=F.cross_entropy(logits,y)
            if category=='old':
                with torch.no_grad():target=F.softmax(teacher(x,b,t).float()/2,-1)
                kl=F.kl_div(F.log_softmax(logits.float()/2,-1),target,reduction='batchmean')*4
                loss=.15*ce+.85*kl
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        with torch.no_grad():
            torch._foreach_clamp_min_([m.log_scale for m in layers],-.35)
            torch._foreach_clamp_max_([m.log_scale for m in layers],.35)
        acc[category][0]+=ce.item()*len(y);acc[category][1]+=len(y)
        seen+=int(part[:,1].sum());targets+=len(y)
        pos=i+1
        savepoint=pos<total and (pos%1200==0 or order[pos][0]!=phase or pos==a.pause)
        if pos%100==0 or pos in (1,10,total) or savepoint:
            rec=dict(step=pos,total=total,phase=phase,tokens=seen,targets=targets,mix=1.,
                seconds=round(elapsed+time.monotonic()-t0,1),peakMiB=int(torch.cuda.max_memory_allocated(device)/1048576),
                cumulativeNLL={k:round(s/n,5) for k,(s,n) in acc.items()})
            log.append(rec);print(json.dumps(rec),flush=True)
        if savepoint:
            save(dict(net=net.state_dict(),opt=opt.state_dict(),recipe=recipe,pos=pos,seen=seen,targets=targets,
               elapsed=elapsed+time.monotonic()-t0,log=log,acc=dict(acc),rng=torch.get_rng_state(),cuda=torch.cuda.get_rng_state(device)),cp)
            if pos==a.pause:return
    assert seen==400000000 and targets==meta['train']['supervised']==sum(v[1] for v in acc.values())
    save(net.state_dict(),root/'latent.pt')
    scales=pack(net,layers,'learned')
    scales['latentSHA256']=digest(root/'latent.pt')
    summary=dict(parameters=COUNT,experimental=True,selection=dict(arm='learned',step=total),recipe=recipe,
                 progress=log,scales=scales,seconds=elapsed+time.monotonic()-t0)
    export(net,root,summary,'trit-128')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for key in ('data','out','base'):p.add_argument('--'+key,type=Path,required=True)
    p.add_argument('--device',default='cuda:0')
    p.add_argument('--budget',type=int,default=16384)
    p.add_argument('--lr',type=float,default=3.1e-6)
    p.add_argument('--scale-lr',type=float,default=.00019)
    p.add_argument('--pause',type=int)
    p.add_argument('--resume',action='store_true')
    run(p.parse_args())
