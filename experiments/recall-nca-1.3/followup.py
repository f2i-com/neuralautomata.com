"""Check repeated-question training and expose the learned gates and run budgets."""
import csv
import json
from pathlib import Path
from statistics import mean
import torch
from model import load_model
from challenge import cases,predict,count,write,summarize

ROOT=Path(__file__).resolve().parent
CATEGORIES=['name','red','blue','green','gold','likes']


@torch.inference_mode()
def inspect(path,device):
    log=json.loads(path.with_suffix('.json').read_bytes())
    g=path.relative_to(ROOT).parts[0]
    kind,seed=log['model'],log['seed']
    name='extended' if g=='extended' else kind
    info=dict(group=g,model=name,seed=seed,params=log['params'],steps=log['options']['updates'],
              words=log['words'],peak=log['peak'],seconds=log['seconds'],development=log['development'],
              stream_digest=log['train_sha256'])
    if g=='pilot' or kind=='bits':return info,[],[]
    net=load_model(path)
    raw=net.controller(torch.eye(6))
    values=raw[:,3:].tanh()
    activation=raw[:,:3]
    gates=(torch.nn.functional.hardsigmoid(activation) if kind in ('clipped','sparse')
           else activation.sigmoid())
    rows=[]
    for token,act,v in zip(CATEGORIES,gates,values):
        rows.append(dict(model=name,seed=seed,word=token,latch=float(act[0]),write=float(act[1]),
                         remove=0. if kind=='additive' else float(act[2]),candidate_norm=float(v.norm())))
    metrics=[]
    if g in ['reading','extended']:
        net=net.to(device)
        for key in ['edit','six_revise','stream','long_run','old_majority']:
            x,q,y,old=cases(key)
            z=predict(net,x.to(device),q.to(device)).cpu()
            metrics.append(dict(model=name,seed=seed,test=key,**count(z,y,old)))
    return info,rows,metrics


if __name__=='__main__':
    torch.set_num_threads(2)
    device='cuda:0' if torch.cuda.is_available() else 'cpu'
    rows,controls,counts=[],[],[]
    for path in sorted(ROOT.glob('*/*/*.pt')):
        info,gates,metrics=inspect(path,device)
        rows.append(info)
        controls.extend(gates)
        counts.extend(metrics)
    for seed in range(1,6):
        group=[r for r in rows if r['seed']==seed and r['steps']==600]
        assert len(group)==9 and len({r['stream_digest'] for r in group})==1
    assert len(rows)==52
    write(ROOT/'budgets.csv',rows)
    write(ROOT/'gates.csv',controls)
    write(ROOT/'followup.csv',list(summarize(counts)))
    print(len(rows),'jobs, words',sum(r['words'] for r in rows),
          'training seconds',round(sum(r['seconds'] for r in rows),2))
    for name in ['primary','retention','rehearsal','clipped','sparse','extended']:
        relevant=[r for r in controls if r['model']==name and r['word'] in ('name','likes')]
        print(name,'inactive update gates on both query words',sum(
            all(r['write']==r['remove']==0. for r in relevant if r['seed']==i) for i in range(1,6)))
