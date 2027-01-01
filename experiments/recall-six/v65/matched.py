"""Exposure control. Repeat the QAT pass with all projections left at full precision until export."""
import argparse,time,math,sys
import torch
import torch.nn.functional as F
from pathlib import Path
from fit import SEED,HERE,setup,make_teacher,get_data,batches,tensors,validate,write,digest,PARENT,TOKEN
from large import Wide,load_training,export

def run(a):
    start=time.monotonic()
    a.out.mkdir(parents=True,exist_ok=False)
    device=setup(a);cuda=device.type=='cuda'
    spec,rows,dev=get_data(a)
    teacher=make_teacher(device)
    m=Wide().to(device);load_training(m,a.start)
    lr=3.5e-5
    opt=torch.optim.AdamW(m.parameters(),lr=lr,betas=(.9,.95),weight_decay=.025,fused=cuda)
    order=batches(rows,a.seed,112);total=len(order)
    base=dict(base=PARENT,arm='extra-fp32-then-ptq',start=digest(a.start/'recall.bin'),tokenizer=TOKEN,
        precision='bf16 autocast, fp32 master' if cuda else 'fp32',peak=lr,epochs=1,batch=112,seed=a.seed,
        device=str(device),torch=str(torch.__version__),temperature=2.,kd=.85,data=spec,
        source={name:digest(HERE/name) for name in ('fit.py','matched.py','large.py')})
    write(a.out/'recipe.json',base)
    m.train()
    for i,ids in enumerate(order):
        f=(i+1)/total;opt.param_groups[0]['lr']=lr*min(1.,f/.045)*(.55+.45*math.cos(math.pi*f))
        opt.zero_grad(set_to_none=True)
        x,b,t,y=tensors(rows,ids,device)
        with torch.autocast(device.type,dtype=torch.bfloat16,enabled=cuda):
            logits=m(x,b,t)
            loss=F.cross_entropy(logits,y)
            if rows[ids[0]][2]=='old':
                with torch.no_grad():target=F.softmax(teacher(x,b,t).float()/2,-1)
                loss=.15*loss+.85*(4*F.kl_div(F.log_softmax(logits.float()/2,-1),target,reduction='batchmean'))
        loss.backward();torch.nn.utils.clip_grad_norm_(m.parameters(),1.,error_if_nonfinite=True);opt.step()
        if i%100==0:print(i,total,round(loss.item(),4),round(time.monotonic()-start,1),flush=True)
    stats=validate(m,dev,device)
    summary=dict(parameters=sum(w.numel() for w in m.parameters()),recipe=base,experimental=True,steps=total,
                 curve=[stats],seconds=time.monotonic()-start,selection=dict(arm='exposure-control',alpha=1))
    export(m,a.out,summary,'trit-128')

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    for name in ('out','data','start'):cli.add_argument('--'+name,required=True,type=Path)
    cli.add_argument('--seed',type=int,default=SEED)
    cli.add_argument('--device',default='cpu')
    run(cli.parse_args())
