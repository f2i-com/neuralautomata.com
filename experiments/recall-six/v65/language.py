"""Local teacher-forced conversation diagnostics with one shared set of targets."""
import argparse,json,sys,math
from pathlib import Path
import numpy as np
import torch
import torch.nn.functional as F
from data65 import lines,decode,encode,sha,HERE
from adapt import Packed
from scale_decode import Large,digest
@torch.inference_mode()
def score(model,items):
    stats=[]
    for i in range(0,len(items),24):
        batch=items[i:i+24]
        x,left=model.tensor([x+y[:-1] for x,y in batch])
        h=model.push(x,left,None)
        idx=[j for j,(_,y) in enumerate(batch) for _ in y]
        t=[k for _,y in batch for k in range(-len(y),0)]
        z=F.linear(h[idx,t],model.read)
        target=torch.tensor([k for x,y in batch for k in y],device=model.device)
        losses=F.cross_entropy(z,target,reduction='none').double().cpu().numpy()
        correct=(z.argmax(1)==target).cpu().numpy()
        j=0
        for x,y in batch:
            n=len(y)
            stats.append(dict(request=sha(x).hex(),tokens=n,loss=float(losses[j:j+n].sum()),hits=int(correct[j:j+n].sum())))
            j+=n
    return stats
def main(a):
    a.out.mkdir(parents=True,exist_ok=False)
    torch.set_num_threads(4);torch.manual_seed(0);torch.backends.cuda.matmul.allow_tf32=False
    if a.device.startswith('cuda'):torch.cuda.set_device(a.device)
    dev=[(x,y) for x,y,g in lines(a.data/'dev.jsonl') if g.startswith('chat.')]
    assert len(dev)==384
    blocked={sha(x) for x,y,g in lines(a.data/'train.jsonl')}
    assert all(sha(x) not in blocked for x,y in dev)
    test=[];total=0
    for record in lines(a.held):
        total+=1
        assert record['split']=='eval'
        row=decode(record)
        item=encode(row) if row else None
        if item and sha(item[0]) not in blocked:test.append(item)
    print('Held conversational examples',len(test),'of',total)
    reports={}
    paths={'v63':HERE.parent/'v63','v64':HERE.parent/'v64',
           **{name:a.train/name for name in ['distilled','plain','large','q4','ptq','qat','second']}}
    results=dict(device=a.device,held=digest(a.held),allHeld=total,dev=digest(a.data/'dev.jsonl'),models=reports)
    for name,folder in paths.items():
        info=json.loads((folder/'writer.json').read_text())
        cls=Large if info.get('parameters')==249073920 else Packed
        model=cls(a.device,folder/'recall.bin',info['sha256'])
        reports[name]={'sha256':info['sha256']}
        for key,items in [('local',dev),('held',test)]:
            stats=score(model,items)
            n=sum(row['tokens'] for row in stats);hits=sum(row['hits'] for row in stats)
            mean=sum(row['loss'] for row in stats)/n
            reports[name][key]=dict(rows=len(stats),tokens=n,hits=hits,nll=mean,ppl=math.exp(mean))
            (a.out/(name+'-'+key+'.jsonl')).write_text(''.join(json.dumps(s)+'\n' for s in stats),encoding='utf8')
        del model
        print(name,*(round(reports[name][k]['ppl'],3) for k in ('local','held')),flush=True)
    (a.out/'summary.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf8')
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    for key in ('data','train','held','out'):cli.add_argument('--'+key,required=True,type=Path)
    cli.add_argument('--device',default='cpu')
    main(cli.parse_args())
