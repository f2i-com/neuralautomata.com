"""Score held-out dialogue and prose under the same packed inference backend.
Pass only token sequences to the decoder. Never emit source text.
"""
from pathlib import Path
import sys,json,argparse,math,hashlib,time
import numpy as np
import torch
from corpus import HERE,digest,stream,tokenizer,old,encode,sha,normalized,dump
from language import score
from scale_decode import Large,Packed
def trials(a):
    prompt=set()
    for x,y,g in stream(a.data/'train.jsonl'):
        prompt.add(sha(x))
    prior={sha(x) for x,y,g in stream(a.prev/'data/train.jsonl')}
    old_rows=[(x,y) for x,y,g in stream(a.prev/'data/dev.jsonl') if g.startswith('chat.')]
    assert len(old_rows)==384
    held=[];skips=[]
    for i,r in enumerate(stream(a.held)):
        assert r['split']=='eval'
        row=old.decode(r)
        if not row:skips.append([i,'format']);continue
        z=encode(row)
        if not z:skips.append([i,'length or special token']);continue
        if sha(z[0]) in prior:skips.append([i,'prior input']);continue
        held.append(z)
    assert len(held)==102 and not any(sha(x) in prompt for x,y in held+old_rows)
    assert [sha(x).hex() for x,y in held]==[r['request'] for r in stream(a.prev/'language/qat-held.jsonl')]
    result={'chat102':held,'prior384':old_rows}
    for x,y,g in stream(a.data/'dev.jsonl'):
        if g.startswith('local.'):g='conversation'
        elif not g.startswith('prose.'):continue
        assert sha(x) not in prompt
        result.setdefault(g,[]).append((x,y))
    return result,skips
def interval(rng,before,after):
    assert [r['request'] for r in before]==[r['request'] for r in after]
    loss=np.array([a['loss']-b['loss'] for b,a in zip(before,after)])
    totals=np.array([a['tokens'] for a in after])
    samples=rng.integers(len(loss),size=(10000,len(loss)),dtype='int32')
    delta=loss[samples].sum(1)/totals[samples].sum(1)
    low,high=np.quantile(delta,[.025,.975])
    return dict(ppRelative=100*math.expm1(loss.sum()/totals.sum()),low=100*math.expm1(low),high=100*math.expm1(high))
def run(a):
    a.out.mkdir(parents=True,exist_ok=False)
    clock=time.monotonic()
    torch.set_num_threads(4);torch.manual_seed(0);torch.backends.cuda.matmul.allow_tf32=False
    if a.device.startswith('cuda'):torch.cuda.set_device(a.device)
    trials_by_group,skips=trials(a)
    paths={'compact':HERE.parent/'v65','q4':HERE.parent/'v65/large','prior':HERE.parent/'v65/ternary',
           'static':a.static,'learned':a.writer}
    rows={};metrics={}
    for label,folder in paths.items():
        spec=json.loads((folder/'writer.json').read_text())
        cls=Packed if label=='compact' else Large
        model=cls(a.device,folder/'recall.bin',spec['sha256'])
        rows[label]={};metrics[label]={'sha256':spec['sha256']}
        for name,items in trials_by_group.items():
            out=score(model,items)
            rows[label][name]=out
            n=sum(r['tokens'] for r in out);loss=sum(r['loss'] for r in out)
            metrics[label][name]=dict(n=len(out),tokens=n,correct=sum(r['hits'] for r in out),loss=loss/n,ppl=math.exp(loss/n))
            (a.out/(label+'-'+name+'.jsonl')).write_text(''.join(json.dumps(r)+'\n' for r in out),encoding='utf8')
        del model
        print(label,{k:round(metrics[label][k]['ppl'],4) for k in trials_by_group},flush=True)
    rng=np.random.default_rng(6603)
    comparison={k:{g:interval(rng,rows[k][g],rows['learned'][g]) for g in trials_by_group} for k in paths if k!='learned'}
    dump(a.out/'summary.json',dict(device=a.device,torch=str(torch.__version__),tf32=False,held=digest(a.held),
        dev=digest(a.data/'dev.jsonl'),skips=skips,seconds=time.monotonic()-clock,seed=6603,models=metrics,
        relativePerplexityChangePercent=comparison))
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ['data','prev','held','static','out']:p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('--writer',type=Path,default=HERE)
    p.add_argument('--device',default='cpu')
    run(p.parse_args())
