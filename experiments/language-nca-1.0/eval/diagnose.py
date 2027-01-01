"""Isolated cells, matched elapsed ticks, memory-free and visible-context controls."""
import torch,argparse,time,hashlib,random,json
from pathlib import Path
from collections import Counter
from lnca.tokens import I,GROUPS,PERSON,SOURCE,ROOT,WORDS
from lnca.runtime import load,Reader,parse_action,parse_query,exact
from lnca.tasks import say
from lnca.train import report
from .score import model_digest

@torch.inference_mode()
def diagnose(folder,device='cpu'):
    torch.set_num_threads(2)
    r=Reader(load(folder,device))
    frozen=model_digest(r.m)
    cities=GROUPS['city']
    # Complete factorial, one gold record per independent trial.
    events=[[('WRITE',s,p,'city',v)] for s in SOURCE for p in PERSON for v in cities]
    plans=[(p,['city']) for s in SOURCE for p in PERSON for _ in cities]
    labels=[e[0][-1] for e in events]
    def count(pred):
        return dict(correct=sum(a==b for a,b in zip(pred,labels)),total=len(labels),histogram=dict(Counter(pred)))
    modes={};signal={}
    for ticks in [1,4,7,14]:
        x=r.write(events,ticks)
        y=x.reshape(-1,4,4,4,32)
        # Difference across cities at the SAME address and source, before asking anything.
        signal[ticks]=dict(input_max_delta=float((y-y[:,0:1])[:,:,0,0].abs().max()),
                           output_max_delta=float((y-y[:,0:1])[:,:,3,3].abs().max()))
        for mode in (['far','input','erased','blocked','shuffled'] if ticks==7 else ['far']):
            z=x if mode not in ('erased','shuffled') else torch.zeros_like(x) if mode=='erased' else y.roll(1,1).reshape_as(x)
            paths=r.trace(z,plans,ticks,block=mode=='blocked',corner='input' if mode=='input' else 'far')
            modes[f'{mode}-{ticks}']=count([p[0]['value'] for p in paths])
    if device.startswith('cuda'):
        with torch.autocast('cuda',dtype=torch.bfloat16):
            bx=r.write(events)
        by=r.trace(bx,plans)
        fx=r.write(events)
        fy=r.trace(fx,plans)
        modes['precision']=dict(condition='BF16 vs FP32 write, identical FP32 read',max_state_delta=float((bx-fx).abs().max()),decisions_changed=sum(a!=b for a,b in zip(by,fy)))
    modes['exact']=count([exact(e).read(*[p,'city']) for e,(p,_) in zip(events,plans)])
    # Four alternatives at the same answer position. Raw next-token associations only.
    closed=[];visible=[]
    for src,p in [(s,p) for s in SOURCE for p in PERSON]:
        for v in cities:
            for mode,arr in [('visible',visible),('closed',closed)]:
                msg='Nia lives in '+v+'. ' if mode=='visible' else ''
                arr.append([I['SAY'],I[src],*r.c.text(msg+'Where does Nia live?',{'Nia':p}),I['ANSWER']])
    for name,rows in [('closed',closed),('visible',visible)]:
        assert len(set(map(len,rows)))==1
        scores=r.m.logits(r.m(r.tensor(rows))[:,-1])[:,[I[v] for v in cities]]
        modes[name]=count([cities[i] for i in scores.argmax(1).tolist()])
    # Randomized key assignment, both destinations already present, one address changed.
    rng=random.Random(117433)
    routing=[]
    for i in range(32):
        names=dict(zip(('Lance','Alice','Dana','Vera','Otis'),rng.sample(PERSON,5)))
        for target,result in [('Alice','Vera'),('Dana','Otis')]:
            messages=['Alice trusts Vera.','Dana trusts Otis.',f'Lance trusts {target}.']
            ops=r.interpret([('S0',s,names) for s in messages])
            writes=[e for op in ops if (e:=parse_action('S0',op))]
            store=exact(writes)
            q=r.interpret([('S1','Who does the person Lance trusts trust?',names)])[0]
            plan=parse_query(q)
            path=store.trace(*plan) if plan else []
            gp=r.trace(r.write([writes]),[plan])[0]
            def ok(a):
                return len(a)==2 and [x['person'] for x in a]==[names['Lance'],names[target]] and [x['value'] for x in a]==[names[target],names[result]]
            routing.append(dict(i=i,target=target,registry=names,ops=ops,plan=q,path=path,grid=gp,exact_ok=ok(path),grid_ok=ok(gp)))
    stats={k:sum(row[k] and other[k] for row,other in zip(routing[::2],routing[1::2])) for k in ['exact_ok','grid_ok']}
    assert frozen==model_digest(r.m)
    obj=dict(name=folder.name,state=frozen,modes=modes,signal=signal,routing_pairs=stats,reroutes=routing)
    report(ROOT/'results/memory'/folder.name/'diagnostic.json',obj)
    print(folder.name,modes['far-7'],signal[7],stats,flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('folders',nargs='+')
    p.add_argument('--device',default='cpu')
    args=p.parse_args()
    for k in args.folders:diagnose(ROOT/'runs'/k,args.device)
