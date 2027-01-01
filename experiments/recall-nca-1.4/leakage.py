"""Post-training interventions on the smooth controller. Diagnostic only."""
import argparse
import csv
from unittest.mock import patch
import torch
from challenge import ROOT, run, scenarios
from model import load_model


@torch.inference_mode()
def measure(device,runs,out):
    torch.set_num_threads(2)
    data=[torch.tensor(x,device=device) for x in scenarios()]
    rows=[]
    for seed in range(1,6):
        net=load_model(ROOT/runs/'soft'/f'seed-{seed}.pt').to(device)
        raw=net.gates()
        for intervention,columns in [('unchanged',[]),('no_aside_writes',[0,1]),
                                     ('no_aside_erasure',[2,3]),('no_aside_updates',[0,1,2,3])]:
            gates=raw.clone()
            if columns:gates[4:,columns]=0
            assert torch.equal(gates[:4],raw[:4])
            with patch.object(net,'gates',return_value=gates):
                scores=run(net,data)
            for test,(n,total) in scores.items():
                rows.append(dict(seed=seed,intervention=intervention,test=test,correct=n,total=total,accuracy=n/total))
        print(seed,'finished',flush=True)
    with (ROOT/out).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--runs',default='runs')
    ap.add_argument('--out',default='leakage.csv')
    ap.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    args=ap.parse_args()
    measure(args.device,args.runs,args.out)
