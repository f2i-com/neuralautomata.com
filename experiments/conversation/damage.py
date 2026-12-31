"""What survives when the newest change hasn't reached all five rows?"""
import argparse
from pathlib import Path
import numpy as np
import torch
from conversation import make, batch, S, ROWS, SEEDS, UNKNOWN
from adaptive import predict, adaptive, LIMIT, LOSSES
from lesions import consolidate
from evaluate import _advance
from benchmark import write

N=512


def order(seed,pattern):
    ids=list(range(S if pattern=='banks' else S*ROWS))
    for i in range(len(ids)-1,0,-1):
        seed=(1664525*seed+1013904223)&0xffffffff
        j=(seed*(i+1))>>32
        ids[i],ids[j]=ids[j],ids[i]
    return [r*S+i for i in ids for r in range(ROWS)] if pattern=='banks' else ids


class Probe:
    def __init__(self,model):
        self.model=model

    def step(self,token,state):
        if len(state)==3:
            empty=state[0]
            topic=empty.new_zeros(len(token),8)
            topic[:,0]=1.
            state=(*state,empty.new_zeros(len(token),2,empty.size(-1)),empty.new_zeros(len(token),2,1),
                   torch.zeros_like(empty),topic)
        return self.model.step(token,state)


@torch.inference_mode()
def test(runs):
    torch.set_num_threads(1)
    rows=[]
    orders={p:torch.tensor([order(i+1,p) for i in range(N)]) for p in ('scatter','banks')}
    for seed in SEEDS:
        model=make('cellular').eval()
        model.load_state_dict(torch.load(runs/f'cellular-{seed}.pt',weights_only=True,map_location='cpu')['model'])
        probe=Probe(model)
        for case in ('changed','second'):
            z=torch.from_numpy(batch(np.random.default_rng(270314),N,case,pronouns=False))
            prefix,question,answer=z[:,:-9],z[:,-9:-3],z[:,-3]
            cells=_advance(model,prefix)[1][2]
            for pattern,seq in orders.items():
                for pct in LOSSES:
                    for policy in ('none','full','adaptive'):
                        holes=torch.zeros(N,S*ROWS,dtype=torch.bool)
                        holes.scatter_(1,seq[:,:S*ROWS*pct//100],True)
                        holes=holes.view(N,ROWS,S)
                        current=cells.clone()
                        current[holes]=0
                        if policy=='adaptive':
                            confidence,guess,steps,passes=adaptive(probe,question,current,holes)
                        else:
                            steps=consolidate(current,holes,LIMIT if policy=='full' else 0)
                            confidence,guess=predict(probe,question,current)
                        correct=int((guess==answer).sum())
                        rows.append(dict(seed=seed,case=case,pattern=pattern,percent=pct,policy=policy,n=N,
                                         correct=correct,accuracy=correct/N,unknown=int((guess==UNKNOWN).sum()),
                                         confident_errors=int(((guess!=answer)&(confidence>=.9)).sum()),
                                         mean_rounds=float(steps.float().mean())))
            print(seed,case,flush=True)
    return rows


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--runs',type=Path,required=True)
    parser.add_argument('--out',type=Path,default=Path(__file__).parent)
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    write(args.out,'robustness.csv',test(args.runs))
