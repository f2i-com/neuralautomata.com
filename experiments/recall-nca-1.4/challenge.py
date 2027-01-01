"""Long-gap retrieval. All checkpoints receive exactly the same utterances."""
import argparse
import csv
import random
from pathlib import Path
from statistics import mean
import torch
from model import load_model, EMPTY

ROOT=Path(__file__).resolve().parent
LAGS=(0,8,32,128,256,512)
MODELS='main answer free isolated open person single soft'.split()


def scenarios():
    rng=random.Random(917024)
    starts=[]; gaps=[]; queries=[]; labels=[]; ends=[]
    for key in range(8):
        p=key+8
        r=key%4
        vals=list(range(16,20) if not r else range(8,16))
        rng.shuffle(vals)
        i,j,k,h=vals[:4]
        a=key//4
        b=1-a
        # Equal numbers of values, missing reports and disagreements.
        # The final active B (relative speaker b) is recorded separately
        # for the intervention that retracts the other speaker.
        tracks=[
            ([(a,i)],i,20),
            ([(a,j),(a,i),(b,i)],i,i),
            ([(b,i),(a,j),(a+2,20)],i,i),
            ([(a,i),(b,j),(b+2,20)],i,20),
            ([],20,20),
            ([(b,i),(b+2,20)],20,20),
            ([(a,j),(b,i),(b+2,20),(a+2,20)],20,20),
            ([(a,i),(a+2,20),(b+2,20)],20,20),
            ([(a,i),(b,j)],21,j),
            ([(b,i),(a,j)],21,i),
            ([(b,i),(a,i),(b,j)],21,j),
            ([(a,j),(b,i),(a,j)],21,i)]
        for pairs,y,remain in tracks:
            starts.append([EMPTY]*(4-len(pairs))+[[s,p,r,v] for s,v in pairs])
            queries.append([5,p,r,20])
            labels.append([y,remain,21 if remain!=20 else k,k,20])
            ends.append([[a+2,p,r,20],[a,p,r,k],[b,p,r,k],[a+2,p,r,20],[b+2,p,r,20]])
            distractors=[]
            for _ in range(LAGS[-1]//8):
                group=[[s,p,r,h if s!=5 else 20] for s in (4,5,6,7)]
                for n,c in [(p,(r+1)%4),(p,(r+2)%4),((p+1)%16,r),(rng.randrange(8),r)]:
                    s=rng.choice((0,1,0,1,2,3)) if n<8 else rng.randrange(2)
                    v=20 if s>=2 else (rng.randrange(16,20) if not c else rng.randrange(16))
                    assert (n,c)!=(p,r)
                    group.append([s,n,c,v])
                rng.shuffle(group)
                distractors.extend(group)
            gaps.append(distractors)
    return starts,gaps,queries,labels,ends


def run(net,data):
    start,gap,q,y,end=data
    pulse=net.encode(q)
    state=net.initial(len(q))
    result={}
    def ask(s):
        s=net.step(s,pulse)
        for _ in range(6):s=net.step(s)
        return s
    def measure(name,s,target):
        pred=net.output(ask(s)).argmax(1)
        result[name]=(pred==target)
    for turn in net.encode(start).unbind(1):state=net.step(state,turn)
    measure('gap_0',state,y[:,0])
    for t,turn in enumerate(net.encode(gap).unbind(1),1):
        state=net.step(state,turn)
        if t in LAGS:measure(f'gap_{t}',state,y[:,0])
    # Flush pending pulses, then remove only the receiver's persistent state.
    for _ in range(6):state=net.step(state)
    measure('flushed',state,y[:,0])
    m,s=state
    damaged=m.clone()
    damaged[:,-1]=0
    measure('reader_lost',(damaged,s),y[:,0])
    for t,turn in enumerate(net.encode(end).unbind(1)):
        state=net.step(state,turn)
        if t!=3:measure(['withdraw','new_claim','agree','','both_gone'][t],state,y[:,[1,2,3,3,4][t]])
    # Repeat one misleading suggestion. Small gate leaks can compound.
    state=net.initial(len(q))
    for turn in net.encode(start).unbind(1):state=net.step(state,turn)
    same=gap.reshape(len(q),-1,8,4)[:,0]
    same=same[same[:,:,0]==4]
    assert len(same)==len(q)
    inject=net.encode(same)
    for t in range(1,LAGS[-1]+1):
        state=net.step(state,inject)
        if t in LAGS:measure('maybe_'+str(t),state,y[:,0])
    # No forks or resets here. Each query and all six silent steps change
    # the state used by the next utterance. Test every response.
    state=net.initial(len(q))
    for turn in net.encode(start).unbind(1):state=net.step(state,turn)
    live=[]
    for t,turn in enumerate(net.encode(gap[:,:128]).unbind(1)):
        state=net.step(state,turn)
        state=ask(state)
        live.append(net.output(state).argmax(1)==y[:,0])
    live=torch.stack(live)
    result['live_128']=live.flatten()
    result['live_all_correct']=live.all(0)
    return {k:(int(v.sum()),v.numel()) for k,v in result.items()}


@torch.inference_mode()
def evaluate(args):
    torch.set_num_threads(2)
    data=[torch.tensor(x,device=args.device) for x in scenarios()]
    rows=[]
    for model in args.models.split(','):
        for seed in range(1,6):
            net=load_model(ROOT/args.runs/model/f'seed-{seed}.pt').to(args.device)
            scores=run(net,data)
            for k,(hits,n) in scores.items():
                rows.append(dict(model=model,seed=seed,test=k,correct=hits,total=n,accuracy=hits/n))
        print(model, *[f"{k}={mean(r['accuracy'] for r in rows if r['model']==model and r['test']==k):.3f}"
                       for k in ('gap_0','gap_512','reader_lost','maybe_512','live_128')],flush=True)
    with (ROOT/args.out).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs',default='runs')
    parser.add_argument('--models',default=','.join(MODELS))
    parser.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    parser.add_argument('--out',default='challenge.csv')
    evaluate(parser.parse_args())
