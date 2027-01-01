"""Controlled 6.5 adaptation. Old-reply token logits come from the frozen 6.3 writer."""
from pathlib import Path
import sys,os,json,math,argparse,time,hashlib,random
from collections import defaultdict
import numpy as np
import torch
import torch.nn.functional as F
from data65 import HERE,lines
from adapt import Writer,OLD,PARENT,packed,collate,digest,save,convert,RELEASE,TOKEN
SEED=650271
def write(f,x):f.write_text(json.dumps(x,indent=2,sort_keys=True)+'\n',encoding='utf8')
def setup(a):
    device=torch.device(a.device)
    if device.type=='cuda':torch.cuda.set_device(device)
    torch.manual_seed(a.seed);torch.set_num_threads(5);torch.backends.cuda.matmul.allow_tf32=False
    assert digest(OLD/'recall.bin')==PARENT and digest(RELEASE/'tokenizer.json')==TOKEN
    return device
def make_teacher(device):
    m=Writer();m.load_state_dict(packed(OLD,'cpu'));return m.requires_grad_(False).eval().to(device)
def batches(rows,seed,size):
    # Homogeneous blocks so only old-knowledge batches need the frozen teacher.
    rng=random.Random(seed); groups=defaultdict(list)
    for i,(x,y,g) in enumerate(rows):groups[g=='old'].append(i)
    result=[]
    for ids in groups.values():
        rng.shuffle(ids);ids.sort(key=lambda i:(len(rows[i][0])+len(rows[i][1]))//12)
        result.extend(ids[k:k+size] for k in range(0,len(ids),size))
    rng.shuffle(result)
    return result
def get_data(a):
    spec=json.loads((a.data/'data.json').read_text())
    for s in ('train','dev'):assert spec[s]['sha256']==digest(a.data/(s+'.jsonl'))
    return spec,list(lines(a.data/'train.jsonl')),list(lines(a.data/'dev.jsonl'))
def tensors(rows,idx,dev):
    return [torch.from_numpy(z).to(dev,non_blocking=True) for z in collate([rows[i][:2] for i in idx])]
@torch.no_grad()
def validate(net,dev,device):
    net.eval(); out={}
    for name in ['old','entity','story','intent','local']:
        rows=[r for r in dev if (r[2].startswith('chat.') if name=='local' else r[2]==name)]
        nll=n=hits=0
        for ids in batches(rows,SEED,80):
            x,b,t,y=tensors(rows,ids,device)
            logits=net(x,b,t).float()
            nll+=F.cross_entropy(logits,y,reduction='sum').item()
            n+=len(y);hits+=int((logits.argmax(-1)==y).sum())
        out[name]=dict(loss=nll/max(1,n),tokens=n,correct=hits)
    return out
def run(a):
    start=time.monotonic()
    device=setup(a);cuda=device.type=='cuda'
    folder=a.out
    if (folder/'writer.json').exists():raise FileExistsError('Completed study. Use a new output.')
    folder.mkdir(exist_ok=a.resume,parents=True)
    spec,rows,dev=get_data(a)
    teacher=make_teacher(device)
    base={'base':PARENT,'seed':a.seed,'tokenizer':TOKEN,'batch':a.batch,'epochs':a.epochs,'arm':a.arm,'data':spec,
        'device':str(device),'hardware':torch.cuda.get_device_name(device) if cuda else 'cpu','torch':str(torch.__version__),
        'precision':'bf16 autocast, fp32 master' if cuda else 'fp32','temperature':2.,'kd':0 if a.arm=='plain' else .85,
        'source':{f:digest(HERE/f) for f in ['fit.py','data65.py','../v64/adapt.py','../v64/lessons64.py','../v61/train.py']}}
    big=a.arm in ('large','qat')
    if big:
        import large
        base['source']['large.py']=digest(HERE/'large.py')
        net=large.Wide().to(device)
        if a.arm=='qat':
            assert a.start
            large.load_training(net,a.start)
            base['start']=digest(a.start/'recall.bin')
            large.enable_ternary(net)
        else:
            large.expand(teacher,net)
            x,b,t,y=tensors(dev,[0,1,2],device)
            with torch.no_grad():
                net.eval()
                delta=(net(x,b,t)-teacher(x,b,t)).abs().max().item()
                print('Initial expansion logit max drift',delta)
                assert delta<.002
    else:
        net=Writer().to(device)
        net.load_state_dict(teacher.state_dict())
    peak=a.lr or dict(plain=1.25e-5,distilled=1.25e-5,large=6.e-6,qat=3.5e-5)[a.arm]
    base['peak']=peak
    params=sum(x.numel() for x in net.parameters())
    assert params==(249073920 if big else 49750400),params
    steps=len(batches(rows,a.seed,a.batch));total=steps*a.epochs
    opt=torch.optim.AdamW(net.parameters(),lr=peak,betas=(.9,.95),weight_decay=.025,fused=cuda)
    cp=folder/'progress.pt'
    pos=0;curve=[]
    if a.resume:
        st=torch.load(cp,map_location='cpu',weights_only=True)
        if st['recipe']!=base:raise RuntimeError('Changed training recipe')
        net.load_state_dict(st['model']);opt.load_state_dict(st['opt']);curve=st['curve'];pos=st['pos']
        torch.set_rng_state(st['rng'])
        if cuda:torch.cuda.set_rng_state(st['cuda'],device)
        del st
    write(folder/'recipe.json',base)
    print(params,'params',total,'steps',len(rows),'rows',peak,flush=True)
    for epoch in range(pos//steps,a.epochs):
        net.train(); order=batches(rows,a.seed+epoch,a.batch)
        for ids in order[pos%steps:]:
            f=(pos+1)/total
            opt.param_groups[0]['lr']=peak*min(1.,f/.045)*(.55+.45*math.cos(math.pi*f))
            opt.zero_grad(set_to_none=True)
            x,b,t,y=tensors(rows,ids,device)
            kd=base['kd'] if rows[ids[0]][2]=='old' else 0.
            if a.arm=='qat':large.ramp(net,f)
            with torch.autocast(device.type,dtype=torch.bfloat16,enabled=cuda):
                output=net(x,b,t)
                ce=F.cross_entropy(output,y)
                if kd:
                    with torch.no_grad():target=F.softmax(teacher(x,b,t).float()/2,-1)
                    kl=4*F.kl_div(F.log_softmax(output.float()/2,-1),target,reduction='batchmean')
                    loss=(1-kd)*ce+kd*kl
                else:loss=ce
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
            opt.step();pos+=1
            if pos%100==0 or pos in (1,10,total):
                print(a.arm,pos,total,'CE',round(ce.item(),4),'time',round(time.monotonic()-start,2),'peakMiB',int(torch.cuda.max_memory_allocated(device)/1048576) if cuda else 0,flush=True)
            if pos%400==0 and total-pos>100 or pos==a.pause:
                save(dict(model=net.state_dict(),opt=opt.state_dict(),recipe=base,pos=pos,curve=curve,
                    rng=torch.get_rng_state(),cuda=torch.cuda.get_rng_state(device) if cuda else None),cp)
                if pos==a.pause:return
        score=validate(net,dev,device);curve.append(score)
        print('dev',[(g,round(v['loss'],4)) for g,v in score.items()],flush=True)
    summary=dict(parameters=params,recipe=base,experimental=True,selection=dict(arm='distilled' if a.arm!='plain' else 'plain',alpha=1.0),
          curve=curve,steps=total,seconds=time.monotonic()-start)
    if big:
        large.export(net,folder,summary,'trit-128' if a.arm=='qat' else 'fp32')
        if a.arm=='large':
            for label,kind in [('q4','q4-128'),('ptq','trit-128')]:
                large.export(net,folder.parent/label,summary,kind)
    else:
        convert(net.cpu().state_dict(),folder/'recall.bin')
        summary['sha256']=digest(folder/'recall.bin')
        write(folder/'writer.json',summary)
    print('Complete',a.arm,round(time.monotonic()-start,2))
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--data',type=Path,required=True);cli.add_argument('--out',type=Path,required=True)
    cli.add_argument('--arm',choices=['plain','distilled','large','qat'],required=True)
    cli.add_argument('--device',default='cpu');cli.add_argument('--seed',type=int,default=SEED)
    cli.add_argument('--lr',type=float);cli.add_argument('--epochs',type=int,default=1);cli.add_argument('--batch',type=int,default=112)
    cli.add_argument('--pause',type=int);cli.add_argument('--start',type=Path);cli.add_argument('--resume',action='store_true')
    run(cli.parse_args())
