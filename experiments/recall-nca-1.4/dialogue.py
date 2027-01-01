"""One evolving grid per dialogue. Probe changing subjects without restoring state."""
import argparse
import csv
import random
import torch
from challenge import ROOT, MODELS
from model import load_model


def session(seed):
    rng=random.Random(seed)
    keys=[(p,r) for p in range(16) for r in range(4)]
    rng.shuffle(keys)
    history=[]
    answers=[]
    # Each of the 64 facts has two possible values. Shuffle both the
    # presentation order and order of the questions in every round.
    facts={}
    for p,r in keys:
        i,j=rng.sample(range(16) if r else range(16,20),2)
        a=rng.randrange(2)
        facts[p,r]=(i,j,a)
        history.append([a,p,r,i])
    for epoch in range(4):
        rng.shuffle(keys)
        for p,r in keys:
            i,j,a=facts[p,r]
            b=1-a
            # Dispute, retract one report, revise survivor, retract last.
            act,v,answer=[(b,j,21),(a+2,20,j),(b,i,i),(b+2,20,20)][epoch]
            history.append([act,p,r,v])
            history.append([rng.choice([4,6,7]),p,r,j if answer!=j else i])
            history.append([5,p,r,20])
            answers.append(answer)
    return history,answers


@torch.inference_mode()
def test(net,x,y):
    state=net.initial(len(x))
    scores=[]
    for t,pulse in enumerate(net.encode(x).unbind(1)):
        state=net.step(state,pulse)
        if t>=64 and (t-64)%3==2:
            for _ in range(6):state=net.step(state)
            scores.append(net.output(state).argmax(-1))
    correct=torch.stack(scores,1)==y
    return correct.cpu()


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    ap.add_argument('--runs',default='runs')
    ap.add_argument('--out',default='dialogue.csv')
    args=ap.parse_args()
    torch.set_num_threads(2)
    x,y=[torch.tensor(a,device=args.device) for a in zip(*(session(61900+i) for i in range(16)))]
    with (ROOT/args.out).open('w',newline='') as f:
        w=csv.writer(f)
        w.writerow(['model','seed','sessions','perfect_sessions','correct','questions','accuracy',
                    'conflict','remaining','correction','empty'])
        for model in MODELS:
            for seed in range(1,6):
                net=load_model(ROOT/args.runs/model/f'seed-{seed}.pt').to(args.device)
                valid=test(net,x,y)
                w.writerow([model,seed,len(x),int(valid.all(1).sum()),int(valid.sum()),valid.numel(),
                            valid.double().mean().item(),*[float(c.float().mean()) for c in valid.split(64,1)]])
            print(model,'finished',flush=True)
