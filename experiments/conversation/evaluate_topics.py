"""Matched, causal topic probes and all 22 retained Recall 3 conditions."""
import argparse
import json
import math
from pathlib import Path
import platform
import numpy as np
import torch
from torch.nn import functional as F
from conversation import make, MODELS, SEEDS, V, UNKNOWN, batch
from evaluate_discourse import cases as old_cases
from benchmark import write
from baselines import count_params, check_parity, profile
from evaluate import cpu_name

SEED=971811
GROUPS={'direct':(0,False,3),'reference':(0,True,3),'delay':(64,True,3),'wide':(0,True,6)}
PROBES=['changed','sibling','second','neighbour','missing']


def cases():
    tests={k:[z for z,_ in pairs] for k,pairs in old_cases().items()}
    for group,(delay,ref,fields) in GROUPS.items():
        for probe in PROBES:
            z=batch(np.random.default_rng(SEED),512,probe,delay,ref,fields)
            tests[group+'_'+probe]=[torch.from_numpy(z)]
            if group in ('reference','delay'):
                assert torch.equal(tests['direct_'+probe][0][:,-3],tests[group+'_'+probe][0][:,-3])
            if probe!='changed':
                # Histories through the edits are identical within each group.
                end=-15 if ref else -9
                assert torch.equal(tests[group+'_changed'][0][:,:end],tests[group+'_'+probe][0][:,:end])
    return tests


@torch.inference_mode()
def score(model,examples,device):
    hits=unknown=cold=total=length=nll=0
    lo,hi=10000,0
    for stories in examples:
        start=int((stories[0]==1).nonzero()[-1,0])
        assert (stories[:,start]==1).all() and (stories[:,-4]==3).all()
        for part in stories.split(32):
            z=part.to(device)
            answer=z[:,-3]
            logits=model(z[:,:-3])[:,-1]
            guess=logits.argmax(-1)
            empty=model(z[:,start:-3])[:,-1].argmax(-1)
            full=model(z[:,:-1])
            torch.testing.assert_close(logits,full[:,-3],atol=.002,rtol=.0001)
            nll+=F.cross_entropy(full.transpose(1,2),z[:,1:],reduction='none').double().sum().item()
            hits+=int((guess==answer).sum())
            cold+=int((empty==answer).sum())
            unknown+=int((guess==UNKNOWN).sum())
            total+=len(z)
            length+=len(z)*(z.size(1)-1)
            lo,hi=min(lo,z.size(1)-3),max(hi,z.size(1)-3)
    assert total==512
    return dict(n=total,correct=hits,accuracy=hits/total,unknown=unknown,cold_accuracy=cold/total,
                min_tokens=lo,max_tokens=hi,perplexity=math.exp(nll/length))


def main(args):
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    torch.set_float32_matmul_precision('highest')
    torch.backends.cudnn.allow_tf32=False
    tests=cases()
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    results,costs=[],[]
    for key in MODELS:
        for seed in SEEDS:
            model=make(key).eval()
            record=torch.load(args.runs/f'{key}-{seed}.pt',map_location='cpu',weights_only=True)
            assert record['seed']==seed and record['steps']==2400
            model.load_state_dict(record['model'])
            model.to(args.device)
            for name,examples in tests.items():
                results.append(dict(key=key,seed=seed,case=name,params=count_params(model),
                                    **score(model,examples,args.device)))
            print(key,seed,[r['correct'] for r in results[-20:]],flush=True)
            model.cpu()
            for name in ('original_0','follow_write_64','reference_changed','delay_changed','wide_sibling'):
                prompt=tests[name][0][:1,:-3].contiguous()
                diff=check_parity(model,prompt,atol=.002,rtol=.0001)
                costs.append(dict(key=key,seed=seed,case=name,max_error=diff,**profile(model,prompt,5)))
            write(out,'measurements.csv',results)
            write(out,'costs.csv',costs)
    report=dict(cpu=cpu_name(),python=platform.python_version(),torch=str(torch.__version__),
                numpy=np.__version__,score_device=args.device,probe_seed=SEED,seeds=SEEDS,
                vocabulary=V,models=MODELS,cases=list(tests))
    (out/'protocol.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8',newline='\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--runs',type=Path,required=True)
    parser.add_argument('--out',type=Path,default=Path(__file__).parent)
    parser.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    main(parser.parse_args())
