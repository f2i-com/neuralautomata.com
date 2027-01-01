"""Score identical held token sequences. Use a separate comparison for the 2x2 experiment."""
from pathlib import Path
import sys,time,torch,numpy as np,json,math,argparse
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'v66'))
from language66 import trials,interval,dump,score,Large,digest,stream
def run(a):
    a.out.mkdir(parents=True,exist_ok=False)
    clock=time.monotonic()
    torch.set_num_threads(4);torch.manual_seed(0);torch.backends.cuda.matmul.allow_tf32=False
    if a.device.startswith('cuda'):torch.cuda.set_device(a.device)
    trials_by_group,skips=trials(a)
    paths={k:a.prior/'train'/k for k in ['static','learned']}
    paths.update({k:a.train/k for k in ('ramp','scale')})
    if a.writer:paths['adapted']=a.writer
    rows={};metrics={}
    for label,folder in paths.items():
        spec=json.loads((folder/'writer.json').read_text())
        cls=Large
        model=cls(a.device,folder/'recall.bin',spec['sha256'])
        rows[label]={};metrics[label]={'sha256':spec['sha256']}
        for name,items in trials_by_group.items():
            out=score(model,items)
            if label in ('static','learned'):
                archived=list(stream(a.prior/'language'/(label+'-'+name+'.jsonl')))
                assert [x['request'] for x in archived]==[x['request'] for x in out]
                assert max(abs(r['loss']-s['loss']) for r,s in zip(out,archived))<.001
            rows[label][name]=out
            n=sum(r['tokens'] for r in out);loss=sum(r['loss'] for r in out)
            metrics[label][name]=dict(n=len(out),tokens=n,correct=sum(r['hits'] for r in out),loss=loss/n,ppl=math.exp(loss/n))
            (a.out/(label+'-'+name+'.jsonl')).write_text(''.join(json.dumps(r)+'\n' for r in out),encoding='utf8')
        del model
        print(label,{k:round(metrics[label][k]['ppl'],4) for k in trials_by_group},flush=True)
    rng=np.random.default_rng(6603)
    comparison={k:{g:interval(rng,rows[k][g],rows['learned'][g]) for g in trials_by_group} for k in paths if k!='learned'}
    if a.writer:
        comparison['6.6To6.7']={g:interval(rng,rows['learned'][g],rows['adapted'][g]) for g in trials_by_group}
    dump(a.out/'summary.json',dict(device=a.device,torch=str(torch.__version__),tf32=False,held=digest(a.held),
        dev=digest(a.data/'dev.jsonl'),skips=skips,seconds=time.monotonic()-clock,seed=6603,models=metrics,
        relativePerplexityChangePercent=comparison))
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ['data','prev','held','train','prior','out']:p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('--writer',type=Path)
    p.add_argument('--device',default='cpu')
    run(p.parse_args())
