"""Resumable four-stage optimisation. Phase 5 lives outside the inference package."""
import hashlib, time, random, json, math, os
from pathlib import Path
import numpy as np
import torch
import torch.nn.functional as F
from .model import Model,SIZES
from .tokens import ROOT,I,PERSON,SOURCE,FIELDS,GROUPS,Codec,tokenizer
from .tasks import examples

BUDGETS={'main':[64000000,16000000,32000000,16000000],
         'pilot':[2097152,2200000,1800000,1600000],
         'short':[262144,540000,400000,300000],
         'smoke':[512,512,512,512]}
def digest(p):
    with open(p,'rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def atomic(obj,p):
    temp=p.with_suffix('.tmp')
    torch.save(obj,temp)
    temp.replace(p)
def report(path,obj):
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(obj,indent=2,ensure_ascii=False),encoding='utf8')
    tmp.replace(path)
def source_digest():
    return hashlib.sha256(b''.join((ROOT/('lnca/'+k+'.py')).read_bytes() for k in
      ['train','tasks','tokens','model','grid'])+(ROOT/'configs/sizes.json').read_bytes()).hexdigest()

def prose(arm,seed,skip=0,smoke=False):
    from .corpus import iter_docs
    epoch=0
    while True:
        items=[('fixture',np.array(Codec().text('Alice likes books. '*100)))] if smoke else iter_docs('train',arm,seed,epoch)
        for key,seq in items:
            if skip>=len(seq):
                skip-=len(seq)
                continue
            for start in range(0,len(seq),512):
                data=seq[start:start+512]
                if skip>=len(data):
                    skip-=len(data)
                    continue
                doc=[I['BOS']] if start==0 else [int(seq[start-1])]
                doc+=data.astype('int64').tolist()
                yield doc[skip:-1],doc[skip+1:],str(key),epoch
                skip=0
        epoch+=1
def pack(rows,device):
    width=max(len(a) for a,b in rows)
    ids=np.zeros((len(rows),width),np.int64)
    targets=np.full_like(ids,-100)
    for j,(x,y) in enumerate(rows):
        ids[j,:len(x)]=x
        targets[j,:len(y)]=y
    return torch.from_numpy(ids).to(device),torch.from_numpy(targets).to(device),int((targets!=-100).sum())

def batch(c,phase,step,seed,budget,stream,docs):
    rows=[]
    repeat=0
    if phase==1:
        while budget:
            a,b,key,e=next(stream)
            take=min(len(a),budget)
            docs.add(key)
            if e:repeat+=take
            rows.append((a[:take],b[:take]))
            budget-=take
            # Do not discard the remainder of an article when a batch ends.
            if take<len(a):stream.put((a[take:],b[take:],key,e))
    else:
        j=0
        while budget:
            pool=examples(c,phase,step+100000*j,seed,max(8,budget//10))
            j+=1
            for prefix,goal in pool:
                x=prefix+goal[:-1]
                if len(x)>budget:break
                rows.append((x,[-100]*(len(prefix)-1)+goal))
                budget-=len(x)
            if budget<48:
                if budget:
                    a,b=pool[-1]
                    z=(a+b)[:budget+1]
                    if len(z)>len(a):rows.append((z[:-1],[-100]*(len(a)-1)+z[len(a):]))
                    else:rows.append((z[:budget],[-100]*budget))
                    budget-=min(budget,len(z)-1 if len(z)>len(a) else len(z))
                if budget and budget<12:
                    rows.append(((pool[0][0]+pool[1][0])[:budget],[-100]*budget))
                    budget=0
    return rows,repeat

class Stream:
    def __init__(self,*args):
        self.source=prose(*args)
        self.back=[]
    def put(self,item):self.back.append(item)
    def __next__(self):return self.back.pop() if self.back else next(self.source)

def grid_loss(m,c,n,seed,step,progress,device,condition):
    # Each row sees one current command. No previous attention states cross calls.
    from .grid import commands_for_batch
    ids,target,queries,assistance,mode=commands_for_batch(m,c,n,seed,step,progress,device,condition)
    x=None
    for cmd in ids:
        x=m.step(x,m(cmd)[:,-1])
    x=m.step(x,m(queries)[:,-1])
    obs=F.pad(queries,(0,1),value=I['OBS'])
    y=m.logits(m(obs,x[:,3,3])[:,-1])
    return F.cross_entropy(y.float(),target,reduction='sum'),len(target),assistance,mode

def run(size='1M',arm='swapped',seed=11,profile='main',device='cuda:0',variant='base',
        max_steps=0,folder=None,full_tokens=None,batch_tokens=None,fp32=False):
    name=f'{profile}-{size}-{arm}-{seed}-{variant}'
    out=Path(folder or ROOT/'runs'/name)
    out.mkdir(parents=True,exist_ok=True)
    path=out/'resume.pt'
    smoke=profile=='smoke'
    torch.set_num_threads(3)
    torch.manual_seed(seed)
    random.seed(seed)
    np.random.seed(seed)
    device=torch.device(device)
    amp=device.type=='cuda' and torch.cuda.is_bf16_supported() and not fp32
    limits=BUDGETS[profile].copy()
    if full_tokens:limits[0]=full_tokens
    batch_tokens=batch_tokens or (32768 if profile=='main' else 4096 if not smoke else 512)
    cap={'1M':32768,'5M':32768,'10M':16384,'25M':8192,'50M':4096,'100M':2048,'250M':1024}[size]
    cap=min(cap,8192) if not amp else cap
    cfg=dict(name=name,size=size,seed=seed,arm=arm,variant=variant,limits=limits,profile=profile,
             batch=batch_tokens,amp=amp,code=source_digest(),tokenizer='byte' if smoke else digest(ROOT/'data/cache/tokenizer.json'),
             corpus='fixture' if smoke else digest(ROOT/'data/cache/documents.json'))
    c=Codec(None if smoke else tokenizer())
    m=Model(size).to(device)
    m.recompute=size in ('100M','250M')
    opt=torch.optim.AdamW([dict(params=[p for p in m.parameters() if (p.ndim>1)==matrix],
       weight_decay=.1 if matrix else 0.) for matrix in (True,False)],lr=.0003,betas=(.9,.95),fused=device.type=='cuda')
    state=dict(phase=1,step=0,seen=0,history=[],labelled=0,seconds=0.,repeated=0,docs=[],modes={})
    if (out/'complete.json').exists():
        done=json.loads((out/'complete.json').read_text())
        if done['config']!=cfg or digest(out/'phase4.pt')!=done['freeze']:raise ValueError('Existing result differs')
        return done
    if path.exists():
        prev=torch.load(path,map_location='cpu',weights_only=True)
        if prev['config']!=cfg:raise ValueError('Configuration changed since checkpoint')
        state=prev['state']
        m.load_state_dict(prev['weights'])
        opt.load_state_dict(prev['opt'])
        torch.set_rng_state(prev['rng'])
        if device.type=='cuda':torch.cuda.set_rng_state(prev['gpu_rng'],device)
        del prev
    print(name,device,'BF16',amp,'step',state['step'],flush=True)
    first=state['step']
    def sync():
        if device.type=='cuda':torch.cuda.synchronize(device)
    def save():
        atomic(dict(weights=m.state_dict(),opt=opt.state_dict(),config=cfg,state=state,
                    rng=torch.get_rng_state(),gpu_rng=torch.cuda.get_rng_state(device) if device.type=='cuda' else None),path)
        report(out/'status.json',dict(config=cfg,**{k:v for k,v in state.items() if k!='docs'}))
    while state['phase']<=4:
        phase=state['phase']
        limit=limits[phase-1]
        docs=set(state['docs'])
        stream=Stream(arm,seed,state['seen'],smoke) if phase==1 else None
        sync()
        t=time.perf_counter()
        while state['seen']<limit:
            step=state['step']
            count=min(limit-state['seen'],batch_tokens)
            frac=(state['seen']+.5*count)/limit
            lr=(.0003 if profile=='main' or size!='1M' else .001)*min(1,frac/.03)*(.55+.45*math.cos(math.pi*max(0,frac-.03)/.97))
            for g in opt.param_groups:g['lr']=lr
            opt.zero_grad(set_to_none=True)
            left=count
            labelled=0
            loss_sum=0
            while left:
                take=min(left,cap)
                left-=take
                width=2 if frac<.4 else 3
                use_grid=phase>=3 and variant!='no-grid' and take>=64 and step%3!=0
                # Per episode count the fixed 6-token writes and 4-token read plus observation.
                per=(width-1)*6+4+5
                ng=take//(2*per) if use_grid else 0
                rows,repeated=batch(c,phase,step*64+left//cap,seed,take-ng*per,stream,docs)
                state['repeated']+=repeated
                x,y,n=pack(rows,device)
                with torch.autocast(device.type,dtype=torch.bfloat16,enabled=amp):
                    h=m(x)
                    # Only form logits at supervised positions.
                    logits=m.logits(h if phase==1 else h[y!=-100])
                    targets=y.flatten() if phase==1 else y[y!=-100]
                    loss=F.cross_entropy(logits.reshape(-1,4096),targets,reduction='sum')
                    if ng:
                        gl,num,assisted,mode=grid_loss(m,c,ng,seed,step,frac,device,variant)
                        loss=loss+gl
                        n+=num
                        state['modes'][mode]=state['modes'].get(mode,0)+ng
                        state['modes']['gold_commands']=state['modes'].get('gold_commands',0)+assisted
                loss.backward()
                loss_sum+=loss.detach()
                labelled+=n
            if labelled:
                for param in m.parameters():
                    if param.grad is not None:param.grad.div_(labelled)
                torch.nn.utils.clip_grad_norm_(m.parameters(),1.,error_if_nonfinite=True)
                opt.step()
            state['labelled']+=labelled
            state['step']+=1
            state['seen']+=count
            if state['step']%100==0 or state['seen']==limit:
                sync()
                print(name,'phase',phase,'step',step+1,'tokens',state['seen'],'loss',round(loss_sum.item()/max(1,labelled),4),
                      'seconds',round(time.perf_counter()-t+state['seconds'],2),flush=True)
            if max_steps and state['step']-first>=max_steps or state['step']%500==0:
                sync()
                state['seconds']+=time.perf_counter()-t
                state['docs']=sorted(docs)
                save()
                t=time.perf_counter()
                if max_steps and state['step']-first>=max_steps:return
        sync()
        atomic(dict(weights=m.state_dict(),config=cfg,phase=phase),out/f'phase{phase}.pt')
        rec=dict(phase=phase,tokens=limit,targets=state['labelled'],seconds=time.perf_counter()-t+state['seconds'],
                 documents=len(docs),repeated=state['repeated'],modes=state['modes'],
                 peak_allocated=torch.cuda.max_memory_allocated(device) if device.type=='cuda' else 0,
                 peak_reserved=torch.cuda.max_memory_reserved(device) if device.type=='cuda' else 0,
                 sha256=digest(out/f'phase{phase}.pt'))
        state['history'].append(rec)
        state.update(phase=phase+1,seen=0,labelled=0,seconds=0.,docs=[],repeated=0,modes={})
        save()
    done=dict(config=cfg,history=state['history'],freeze=digest(out/'phase4.pt'))
    report(out/'complete.json',done)
    return done
