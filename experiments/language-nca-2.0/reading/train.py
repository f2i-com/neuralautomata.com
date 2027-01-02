"""One jointly trained model. Sampling state is the seed, batch size and update number."""
import argparse,time,math,os,random,hashlib,sys,platform
import numpy as np
import torch
from torch.nn import functional as F
from .schema import *
from .model import Reader

def tensors(split,device):
    with np.load(RUN/(split+'.npz'),allow_pickle=False) as z:
        return {k:torch.as_tensor(z[k],device=device,dtype=torch.long) for k in z}

def batch_at(data,idx):
    return tuple(data[k].index_select(0,idx) for k in ['x','sp','rels','y','grid','query'])

def grids(g,q):
    b=len(g)
    # Slot 256 is padding. Occupied slots have one categorical feature per field.
    slots=g[:,:,0]+256*(g[:,:,2]==0)
    z=torch.zeros((b,257,64),device=g.device)
    z.scatter_(1,slots[...,None].expand(-1,-1,64),
            torch.zeros((b,g.size(1),64),device=g.device).scatter_(2,g[:,:,1:],1.))
    target=torch.zeros(b,64,device=g.device).scatter_(1,q,1.)
    return z[:,:256],target,z[:,:256,32:48].sum(-1)>0

def objectives(model,batch,contrast=True):
    x,sp,rels,y,g,q=batch
    b=len(y)
    # Four separately encoded windows. The dialogue question trains two heads.
    ids=x.transpose(0,1).reshape(4*b,-1)
    h,mask=model.encode(ids)
    fact,query,check,plan=h.chunk(4)
    rel,act,ref,_,_=model.head(query[:,0]).split(HEADS,-1)
    types=model.head(fact[:,0])[:,-len(REL):]
    verify=model.head(check[:,0])[:,sum(HEADS[:3]):sum(HEADS[:4])]
    # On every fourth training row, use the model's own detached question plan.
    if model.training:
        use=torch.arange(b,device=x.device)%4==0
        draft=x[:,3,:3].clone()
        draft[:,1]=16+act.detach().argmax(1)
        draft[:,2]=32+rel.detach().argmax(1)
        # Encode predicted plans without supplying the target sentence or evidence.
        with torch.no_grad():mix,_=model.encode(draft)
        plan=torch.where(use[:,None,None],mix,plan[:,:3])
    else:plan=plan[:,:3]
    decoder=torch.stack([torch.full_like(y[:,0],6),64+y[:,1]],1)
    z=model.decode(plan,None,decoder)
    raw_target=torch.stack([64+y[:,1],80+y[:,0]],1)
    caption=F.cross_entropy(z.reshape(-1,VOCAB),raw_target.flatten())
    spn=F.cross_entropy(model.span(fact).reshape(-1,4),sp.flatten(),ignore_index=-1)
    kind=F.binary_cross_entropy_with_logits(types,rels.float(),pos_weight=types.new_full((len(REL),),6.))
    relation_loss=F.cross_entropy(rel,y[:,0])
    if contrast:
        # Within-batch supervised contrast. Ignore self-pairs and singleton classes.
        c=F.normalize(query[:,0].float(),dim=1)
        logits=c@c.T/.12
        diag=torch.eye(b,dtype=torch.bool,device=ids.device)
        same=(y[:,0,None]==y[None,:,0])&~diag
        related=logits.masked_fill(diag,-1e4).log_softmax(1)
        relation_loss=relation_loss-.10*((related*same).sum(1)/same.sum(1).clamp(min=1)).mean()
    cells=model.cells(*grids(g,q))
    cell=F.cross_entropy(cells,y[:,4],ignore_index=-1)
    losses=torch.stack([(spn+kind)*.5,F.cross_entropy(ref,y[:,2]),
        .5*(relation_loss+F.cross_entropy(act,y[:,1])),.5*(F.cross_entropy(verify,y[:,3])+cell),caption])
    hits=torch.stack([(types.gt(0)==rels.bool()).all(1).sum(),(ref.argmax(1)==y[:,2]).sum(),
        (rel.argmax(1)==y[:,0]).sum(),(verify.argmax(1)==y[:,3]).sum(),
        (z.argmax(2)==raw_target).all(1).sum(),(cells.argmax(1)==y[:,4]).sum()])
    return losses,hits

def load_pt(p,dev='cpu'):return torch.load(p,map_location=dev,weights_only=True)
def save_pt(path,x):
    tmp=path.with_suffix('.tmp')
    torch.save(x,tmp);tmp.replace(path)
def indices(n,seed,steps,batch):
    gen=torch.Generator().manual_seed(seed+23015)
    return torch.cat([torch.randperm(n,generator=gen) for _ in range(math.ceil(steps*batch/n))])[:steps*batch].view(steps,batch)
def init(size,seed,device):
    torch.manual_seed(seed)
    return Reader(size).to(device)
def rate(i,steps):
    warm=max(1,round(steps*.05))
    return .0003*min((i+1)/warm,.5+.5*math.cos(math.pi*max(0,i-warm)/(steps-warm)))
def inputs():
    paths=[RUN/'streams.json',DATA/'manifest.json',RUN/'vocab.json',RUN/'train.npz',RUN/'dev.npz']+[ROOT/'reading'/s for s in ['train.py','schema.py','model.py','cache.py']]
    return {p.relative_to(ROOT).as_posix():sha(p) for p in paths}

def run(size,seed,steps,batch,folder,device,resume=False,contrast=True,stop=None):
    torch.set_num_threads(3)
    gpu=device.startswith('cuda')
    if gpu:
        torch.cuda.set_device(device)
        torch.cuda.reset_peak_memory_stats()
    folder=Path(folder);folder.mkdir(parents=True,exist_ok=True)
    source=inputs()
    model=init(size,seed,device)
    data=tensors('train',device);dev=tensors('dev',device)
    sampler=indices(len(data['y']),seed,steps,batch)
    signature=hashlib.sha256(sampler.numpy().tobytes()).hexdigest()
    idx=sampler.to(device)
    tokens=(data['x'].ne(0).sum((1,2))+2)[idx].sum(1).cumsum(0).cpu().tolist()
    dtype=torch.bfloat16 if gpu else torch.float32
    meta=dict(counts=model.counts(),seed=seed,steps=steps,batch=batch,precision=str(dtype),contrast=contrast,
              inputs=source,sampler=signature,torch=str(torch.__version__),device=torch.cuda.get_device_name() if gpu else 'CPU')
    path=folder/'state.pt'
    if (folder/'config.json').exists():
        assert read(folder/'config.json')==meta,'Refusing to mix changed data, config or source with saved state'
        if resume and (folder/'done.json').exists():
            assert sha(folder/'final.pt')==read(folder/'done.json')['sha']
            return read(folder/'done.json')
        if not resume:raise FileExistsError(folder)
    write(folder/'config.json',meta)
    opt=torch.optim.AdamW(model.parameters(),lr=.0003,weight_decay=.01,fused=gpu)
    start=0;hist=[];elapsed=0;best=-1.
    if path.exists() and resume:
        chk=load_pt(path)
        assert chk['signature']==signature
        model.load_state_dict(chk['net']);opt.load_state_dict(chk['opt'])
        torch.set_rng_state(chk['cpu'])
        if gpu:torch.cuda.set_rng_state(chk['cuda'])
        start=chk['next'];hist=chk['history'];elapsed=chk['elapsed'];best=chk['best']
        del chk
    def amp():return torch.autocast(device_type='cuda',dtype=dtype,enabled=gpu)
    def sync():
        if gpu:torch.cuda.synchronize()
    sync();begin=time.perf_counter()
    acc=torch.zeros(5,device=device);seen=0
    for i in range(start,steps):
        model.train()
        opt.param_groups[0]['lr']=rate(i,steps)
        opt.zero_grad(set_to_none=True)
        with amp():
            losses,_=objectives(model,batch_at(data,idx[i]),contrast)
            total=losses.sum()
        total.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,foreach=True)
        opt.step()
        acc+=losses.detach();seen+=1
        if i==24:
            sync();print(size,seed,'25 updates',round(time.perf_counter()-begin,2),'s',flush=True)
        if (i+1)%512==0 or i+1==steps or i+1==stop:
            model.eval()
            with torch.inference_mode(),amp():
                dv=torch.stack([objectives(model,batch_at(dev,u),contrast)[1] for u in torch.arange(len(dev['y']),device=device).split(batch)]).sum(0).cpu()/len(dev['y'])
            sync()
            duration=elapsed+time.perf_counter()-begin
            row=dict(step=i+1,loss=(acc/seen).tolist(),dev=dv.tolist(),elapsed=duration,tokens=tokens[i])
            if not all(math.isfinite(k) for k in row['loss']):raise ValueError('Divergence')
            hist.append(row);acc.zero_();seen=0
            score=float(dv.mean())
            if score>best:
                best=score
                save_pt(folder/'best.pt',model.state_dict())
            print(size,seed,i+1,'dev',np.round(dv.numpy(),3),'elapsed',round(duration,1),flush=True)
            save_pt(path,dict(net=model.state_dict(),opt=opt.state_dict(),next=i+1,signature=signature,
                cpu=torch.get_rng_state(),cuda=torch.cuda.get_rng_state() if gpu else None,
                history=hist,elapsed=duration,best=best))
            write(folder/'progress.json',hist)
            if i+1==stop and i+1<steps:return
    save_pt(folder/'final.pt',model.state_dict())
    duration=hist[-1]['elapsed']
    result=dict(**meta,tokens=tokens[-1],seconds=duration,gpu_hours=duration/3600 if gpu else 0,
        peak_bytes=torch.cuda.max_memory_allocated() if gpu else None,throughput=tokens[-1]/duration,
        sha=sha(folder/'final.pt'),best_sha=sha(folder/'best.pt'),history=hist)
    write(folder/'done.json',result)
    return result
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--size',choices=SIZE,default='10m');p.add_argument('--seed',type=int,default=11)
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--pilot',action='store_true');p.add_argument('--resume',action='store_true')
    p.add_argument('--updates',type=int,default=8192);p.add_argument('--batch',type=int,default=88)
    a=p.parse_args()
    run(a.size,a.seed,256 if a.pilot else a.updates,a.batch,RUN/('pilot' if a.pilot else 'individual')/f'{a.size}-{a.seed}',a.device,a.resume)
