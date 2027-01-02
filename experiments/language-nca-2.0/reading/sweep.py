"""Freeze the development recipe and resume only matching checkpoints."""
import argparse,sys
from .train import *
def settings():
    meta=read(DATA/'manifest.json')
    for k in ('train','dev','test'):
        assert meta['splits'][k]['sha256']==sha(DATA/f'{k}.jsonl'),k
    assert read(RUN/'streams.json')['manifest']==sha(DATA/'manifest.json')
    return dict(version='reading-2.0',sizes=list(SIZE),seeds=list(SEEDS),steps=1536,batch=88,
        source=inputs(),pilot=read(RUN/'pilot/10m-11/done.json')['sha'],
        reason='256-step 10M pilot reached 96.1% on development relation labels. Three 512-step blocks at fixed exposure enable three seeds and every size within the experiment budget.',
        loss=['span_and_relation','referent','relation_and_action_with_contrast','evidence_and_cells','frame_decoder'],
        split='dev',primary='graph',precision='fp32',endpoint='final',minimum_support=.95,minimum_coverage=.8,
        require_safe_review=True,selection='Smallest qualified size within .02 overall and .05 per skill of best qualified development mean. Otherwise research only.',
        counts=read(RUN/'smoke.json')['counts'],hardware='NVIDIA GeForce RTX 5090',schedule='5% warmup cosine AdamW 3e-4, weight decay .01, norm 1',grid_ticks=[0,1,2,4,8])
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--freeze',action='store_true')
    p.add_argument('--sizes',nargs='+',choices=SIZE,default=list(SIZE))
    p.add_argument('--seeds',nargs='+',type=int,choices=SEEDS,default=SEEDS)
    p.add_argument('--resume',action='store_true');p.add_argument('--control',action='store_true')
    p.add_argument('--device',default='cuda:0')
    p.add_argument('--jobs',nargs='+')
    a=p.parse_args()
    conf=settings()
    path=RUN/'manifest.json'
    if a.freeze and not path.exists():write(path,conf)
    assert conf==read(path),'Different recipe, corpus, or training inputs. Use a separate run root.'
    if a.freeze:return
    jobs=a.jobs or [f'{size}-{seed}' for seed in a.seeds for size in a.sizes]
    for key in jobs:
        size,seed=key.split('-')
        assert size in conf['sizes'] and int(seed) in conf['seeds']
        folder=RUN/('control' if a.control else 'main')/key
        run(size,int(seed),conf['steps'],conf['batch'],folder,a.device,a.resume,not a.control)
if __name__=='__main__':main()
