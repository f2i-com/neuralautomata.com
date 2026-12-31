"""Replay Recall 2 and matched, held-out pronoun probes on every checkpoint."""
import argparse
import json
from pathlib import Path
import platform
import numpy as np
import torch
from discourse import make, MODELS, SEEDS, V, refer
from benchmark import cases as previous, score, PROBE_SEED, write
from baselines import count_params, check_parity, profile
from evaluate import cpu_name

HERE=Path(__file__).resolve().parent


def cases():
    groups=previous()
    for delay in (0,64):
        for kind in ('named','write','follow','follow_write'):
            pairs=[]
            for z,old in groups['both_'+str(delay)]:
                prompt=torch.from_numpy(refer(z.numpy(),kind))
                assert torch.equal(z[:,-3:],prompt[:,-3:])
                pairs.append((prompt,old))
            groups[kind+'_'+str(delay)]=pairs
    return groups


def main(args):
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    torch.set_float32_matmul_precision('highest')
    torch.backends.cudnn.allow_tf32=False
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    tests=cases()
    results,costs=[],[]
    for key in MODELS + ['pilot']:
        for seed in SEEDS:
            model=make(key).eval()
            record=torch.load(args.runs/f'{key}-{seed}.pt',map_location='cpu',weights_only=True)
            assert record['seed']==seed and record['steps']==2000
            model.load_state_dict(record['model'])
            m=model.to(args.device)
            for name,examples in tests.items():
                scores=score(m,examples,args.device)
                results.append(dict(key=key,seed=seed,case=name,params=count_params(m),**scores))
            print(key,seed,[r['correct'] for r in results[-len(tests):]],flush=True)
            model.cpu()
            # Prescribed original lengths for direct cost comparisons.
            for name in ('original_0','original_16','original_64','both_0','both_64','follow_write_64'):
                prompt=tests[name][0][0][:1,:-3].contiguous()
                diff=check_parity(model,prompt,atol=.001,rtol=.0001)
                costs.append(dict(key=key,seed=seed,case=name,max_error=diff,**profile(model,prompt,5)))
            write(out,'measurements.csv',results)
            write(out,'costs.csv',costs)
    report=dict(cpu=cpu_name(),python=platform.python_version(),torch=str(torch.__version__),
                numpy=np.__version__,score_device=args.device,probe_seed=PROBE_SEED,seeds=SEEDS,
                vocabulary=V,models=MODELS+['pilot'],cases=list(tests))
    (out/'protocol.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8',newline='\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--runs',type=Path,required=True)
    parser.add_argument('--out',type=Path,default=HERE)
    parser.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    main(parser.parse_args())
