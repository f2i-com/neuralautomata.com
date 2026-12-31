"""Replay the original probes and test paired, previously unseen word orders."""
import argparse
import csv
import json
import math
import platform
from pathlib import Path
from statistics import fmean

import numpy as np
import torch
from torch.nn import functional as F

import dialogues as d
from shared import make, MODELS, SEEDS, V
from baselines import profile, count_params, check_parity
from evaluate import heldout, cpu_name
from stress import variants

HERE=Path(__file__).parent
PROBE_SEED=661981
# Thirty-two batches with one common template per utterance. Cycle the
# question forms so even rare phrasings are guaranteed representation.
def paraphrases(mode, delay):
    rng=np.random.default_rng(PROBE_SEED)
    forms=d.TEST_QUESTIONS if mode in ('new_questions','both') else d.TRAIN_QUESTIONS
    for i in range(32):
        z,old=d.batch(rng,16,2,delay,mode)
        visit=np.where(z[0]==1)[0][-1]
        names=z[:,visit:-4]
        names=names[(names>=12)&(names<20)].reshape(len(z),1)
        words=forms[i%len(forms)].split()
        q=np.concatenate([names if w=='{name}' else np.full_like(names,d.VOCAB.index(w)) for w in words],1)
        z=np.concatenate((z[:,:visit+1],q,z[:,-4:]),1)
        assert (z[:,-3]!=old).sum()==len(z)//2
        yield torch.from_numpy(z),torch.from_numpy(old)


def cases():
    original=heldout()
    groups={'original_'+str(delay):[pair] for delay,pair in original.items()}
    z,old=original[0]
    for name,prompt in variants(z[:,:-3]).items():
        if name!='original':
            groups[name]=[(torch.cat((prompt,z[:,-3:]),1),old)]
    pairs=[]
    for mode,delay in [('train',0),('new_questions',0),('new_facts',0),('both',0),('both',16),('both',64)]:
        groups[mode+'_'+str(delay)]=data=list(paraphrases(mode,delay))
        target=torch.cat([z[:,-3] for z,_ in data])
        previous=torch.cat([o for _,o in data])
        if pairs:
            assert torch.equal(target,pairs[0]) and torch.equal(previous,pairs[1])
        else:
            pairs=[target,previous]
    return groups


@torch.inference_mode()
def score(model, examples, device):
    counts=np.zeros(9,dtype=np.int64)
    nll=0.
    lengths=[]
    for story,old in examples:
        boundary=int((story[0]==1).nonzero()[-1,0])
        assert (story[:,boundary]==1).all() and (story[:,-4]==3).all()
        for z,prev in zip(story.split(16),old.split(16)):
            z,prev=z.to(device),prev.to(device)
            n=len(z)
            lengths.extend([z.size(1)-3]*n)
            # The answer and all following tokens are physically absent.
            scores=model(z[:,:-3])[:,-1]
            guess=scores.argmax(-1)
            cold=model(z[:,boundary:-3])[:,-1].argmax(-1)
            full=model(z[:,:-1])
            torch.testing.assert_close(scores,full[:,-3],atol=.001,rtol=.0001)
            nll+=F.cross_entropy(full.transpose(1,2),z[:,1:],reduction='none').double().sum().item()
            answer=z[:,-3]
            changed=answer!=prev
            hits=guess==answer
            counts+=np.array([n,int(hits.sum()),int(changed.sum()),int((hits&changed).sum()),
                              int(((guess==prev)&changed).sum()),int((cold==answer).sum()),
                              int(((guess<20)|(guess>=32)).sum()),n*(z.size(1)-1),int((hits&~changed).sum())])
    n,hits,updated,correct,stale,cold,other,tokens,unchanged=map(int,counts)
    assert n==512 and updated==256
    return dict(n=n,correct=hits,updated_correct=correct,unchanged_correct=unchanged,stale=stale,
                cold_correct=cold,other_words=other,min_tokens=min(lengths),max_tokens=max(lengths),
                mean_tokens=fmean(lengths),accuracy=hits/n,updated_accuracy=correct/updated,
                unchanged_accuracy=unchanged/updated,stale_rate=stale/updated,cold_accuracy=cold/n,
                perplexity=math.exp(nll/tokens),targets=tokens)


def write(out,name,rows):
    with (out/name).open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


def main(args):
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    torch.set_float32_matmul_precision('highest')
    torch.backends.cudnn.allow_tf32=False
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    tests=cases()
    results,costs=[],[]
    for key in MODELS:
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
            for name in ('original_0','original_16','original_64','both_0','both_64'):
                prompt=tests[name][0][0][:1,:-3].contiguous()
                diff=check_parity(model,prompt,atol=.001,rtol=.0001)
                costs.append(dict(key=key,seed=seed,case=name,max_error=diff,**profile(model,prompt,5)))
            write(out,'measurements.csv',results)
            write(out,'costs.csv',costs)
    report=dict(cpu=cpu_name(),python=platform.python_version(),torch=str(torch.__version__),
                numpy=np.__version__,score_device=args.device,probe_seed=PROBE_SEED,seeds=SEEDS,
                vocabulary=V,models=MODELS,cases=list(tests))
    (out/'protocol.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8',newline='\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--runs',type=Path,required=True)
    parser.add_argument('--out',type=Path,default=HERE)
    parser.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    main(parser.parse_args())
