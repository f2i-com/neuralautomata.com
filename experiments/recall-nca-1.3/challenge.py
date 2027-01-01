"""Fixed histories challenge all models. No training or checkpoint selection."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path
import random
from statistics import mean
import torch
from model import LIKES, BLANK, load_model

ROOT=Path(__file__).resolve().parent
# Four label rotations per independently sampled layout give balanced classes.
# n, number of corrections (negative for repeated confirmations), number of layouts.
SCENARIOS={
    'held_triples': (3,0,32), 'edit': (3,1,32), 'four_edits': (4,2,32),
    'six': (6,0,32), 'six_revise': (6,12,24),
    'eight_revise': (8,24,16), 'sixteen': (16,0,16),
    'stream': (16,48,16), 'restate': (4,-16,16),
    'long_run': (4,96,16), 'old_majority': (4,16,16),
}


def cases(key):
    n,updates,layouts=SCENARIOS[key]
    rng=random.Random(20600+list(SCENARIOS).index(key))
    all_rows=[]
    for _ in range(layouts):
        group=[0,1]+rng.sample(range(2,max(n,6)),n-2)
        rng.shuffle(group)
        current={i:rng.randrange(4) for i in group}
        facts=list(current.items())
        for i in range(abs(updates)):
            a=group[0] if key=='old_majority' else rng.choice(group)
            if updates>0 and (key!='old_majority' or i==updates-1):
                current[a]=(current[a]+rng.randint(1,3))%4
            facts.append((a,current[a]))
        for j in range(4):
            all_rows.append([(a,(c+j)%4) for a,c in facts])
    x,labels,stale,questions=[],[],[],[]
    for facts in all_rows:
        names=list(dict(facts))
        x.append([i for a,c in facts for i in (a,LIKES,16+c)])
        labels.append([dict(facts)[a] for a in names])
        questions.append(names)
        old=[]
        for a in names:
            history=[col for person,col in facts if a==person]
            old.append(history[-2] if len(history)>1 and history[-2]!=history[-1] else -1)
        stale.append(old)
    return tuple(torch.tensor(v) for v in (x,questions,labels,stale))


def predict(model,x,q,*,gap=0,clear=False,erase=False,damage=False,no_diffusion=False):
    """Factor common prefix for speed. Each query branches from a private copy."""
    prior=getattr(model,'core',None)
    b,n=q.shape
    lanes=8 if prior is not None else 1
    if prior is not None:
        core=prior
        inputs=model.alphabet[x].transpose(1,2).flatten(0,1)
        words=model.alphabet[q.flatten()].flatten()
        verb=torch.full_like(words,6)
    else:
        core=model
        inputs=x
        words=q.flatten()
        verb=torch.full_like(words,LIKES)
    state=core.initial(b*lanes)
    def tick(state,tok):
        if prior is not None:
            return core.step(state,tok)[0]
        return core.step(state,tok,no_diffusion=no_diffusion)
    for token in list(inputs.unbind(1))+[None]*gap:
        state=tick(state,token)
    k,m,s=state
    if damage:
        m=m.clone()
        m[:,-1]=0
    if clear or erase:
        k,s=k*0,s*0
        if erase:m=m*0
    def duplicate(a):
        return a.unflatten(0,(b,lanes)).repeat_interleave(n,dim=0).flatten(0,1)
    state=tuple(duplicate(t) for t in (k,m,s))
    for token in [words,verb]+[None]*7:
        state=tick(state,token)
    return core.read(state).view(b,n,lanes,4).mean(2)


def count(z,y,old):
    win=z.argmax(-1)==y
    edited=old>=0
    stale=z.argmax(-1)==old
    return dict(total=win.numel(),episodes=len(y),correct=int(win.sum()),
                complete=int(win.all(1).sum()),edits=int(edited.sum()),
                updated=int((edited&win).sum()),stale=int(stale.sum()),other=int((~edited&win).sum()))


@torch.inference_mode()
def run(path,device):
    model=load_model(path).to(device)
    kind=path.parent.name
    seed=int(path.stem.split('-')[1])
    rows=[]
    tests=[(k,k,{}) for k in SCENARIOS]
    tests.extend([('gap32','six_revise',dict(gap=32)),
                  ('clear6','six_revise',dict(gap=6,clear=True)),
                  ('erase6','six_revise',dict(gap=6,erase=True))])
    if kind in ('primary','isolated','retention'):
        tests.extend([('destroy_reader','six_revise',dict(gap=6,clear=True,damage=True)),
                      ('reader_no_mix','six_revise',dict(gap=6,clear=True,damage=True,no_diffusion=True))])
    for name,key,opts in tests:
        x,q,y,old=cases(key)
        x,q=x.to(device),q.to(device)
        chunk=16 if kind=='bits' else 64
        z=torch.cat([predict(model,u,v,**opts).cpu() for u,v in zip(x.split(chunk),q.split(chunk))])
        assert torch.isfinite(z).all()
        # Compare the branched implementation against direct model calls.
        if seed==1 and name in ('edit','six_revise','stream','clear6','destroy_reader'):
            opts=opts.copy()
            gap=opts.pop('gap',0)
            if 'damage' in opts:opts['damage_reader']=opts.pop('damage')
            xx=torch.cat([x[:5],x.new_full((5,gap),BLANK),q[:5,:1],x.new_full((5,1),LIKES)],1)
            torch.testing.assert_close(z[:5,0],model(xx,**opts).cpu(),rtol=3e-4,atol=2e-4)
        rows.append(dict(model=kind,seed=seed,test=name,**count(z,y,old)))
    print(kind,seed,'complete histories',*(r['complete'] for r in rows),flush=True)
    return rows


def summarize(rows):
    groups=defaultdict(list)
    for r in rows:groups[r['model'],r['test']].append(r)
    for (kind,name),group in groups.items():
        n=lambda k:sum(row[k] for row in group)
        intact=n('total')-n('edits')
        yield dict(model=kind,test=name,seeds=len(group),questions=n('total'),episodes=n('episodes'),
                   accuracy=n('correct')/n('total'),all_people=n('complete')/n('episodes'),
                   revised=n('updated')/n('edits') if n('edits') else '',
                   returned_old=n('stale')/n('edits') if n('edits') else '',
                   others=n('other')/intact if intact else '')


def write(path,rows):
    with path.open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=parser.parse_args()
    torch.set_num_threads(2)
    rows=[]
    for path in sorted((ROOT/'runs').glob('*/*.pt')):
        rows.extend(run(path,args.device))
    write(ROOT/'challenge_seeds.csv',rows)
    write(ROOT/'challenge.csv',list(summarize(rows)))
