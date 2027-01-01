"""Probe the boundaries of two-fact binding without additional training."""
from itertools import permutations
from pathlib import Path
from collections import defaultdict
import csv
import statistics
import json
import torch

from binding import FOLDS, load_model, data
from train import reset_fast

ROOT = Path(__file__).resolve().parent


def triples(fold):
    """One unseen pair plus any third distinct name, all orders and distinct colours."""
    rows,labels = [],[]
    for a,b in FOLDS[fold]:
        for c in set(range(6))-{a,b}:
            for order in permutations([a,b,c]):
                for colours in permutations(range(4),3):
                    facts = [v for n,y in zip(order,colours) for v in (n,10,y+6)]
                    for q,y in zip(order,colours):
                        rows.append(facts+[q,10])
                        labels.append(y)
    assert len(rows)==5184==len(set(map(tuple,rows)))
    return torch.tensor(rows),torch.tensor(labels)


def keep_slow(state,variant):
    f,m,s = state
    if variant == 'swap':
        # Move the state between the (a,c,b,d) and (a,d,b,c) episodes,
        # keeping question, names and order intact. Move all bit lanes together.
        m = m.view(6,4,4,2,-1,16,19).transpose(1,2).reshape_as(m)
    if variant == 'erase':
        m = torch.zeros_like(m)
    return f*0,m,s*0


@torch.inference_mode()
def run(path,device):
    row = json.loads(path.with_suffix('.json').read_bytes())
    model = load_model(path).to(device)
    fold = row['fold']
    out = dict(group=path.parent.name,model=model.kind,fold=fold,seed=row['seed'])
    x,y = [t.to(device) for t in data(fold,True)]
    barrier = model.core.links.clone()
    dst,src = barrier.nonzero().T
    barrier[dst[(dst%4==2)&(src%4==1)],src[(dst%4==2)&(src%4==1)]]=0
    def predict(**kw):
        return model(x,**kw).argmax(-1)
    def acc(ok):
        return int(ok.sum())/len(ok)
    gap=6 if row['options']['interrupt'] else 0
    out['wall'] = acc(predict(links=barrier,gap=gap)==y)
    assert out['wall']==.25
    if gap:
        for delay in (6,12,24):
            out['clear'+str(delay)] = acc(predict(gap=delay,interrupt=reset_fast)==y)
        assert out['clear6']==row['scores']['clear6']['correct']/len(x)
        out['erase'] = acc(predict(gap=6,interrupt=lambda s:keep_slow(s,'erase'))==y)
        swapped = predict(gap=6,interrupt=lambda s:keep_slow(s,'swap'))
        yswap = y.view(6,4,4,2).transpose(1,2).reshape(-1)
        assert torch.equal(yswap,y.view(-1,2).flip(1).flatten())
        diff = yswap!=y
        out['kept_original'] = acc((swapped==y)[diff])
        out['followed_swap'] = acc((swapped==yswap)[diff])
    else:
        # Three facts with no gap, 11 tokens then 7 silent ticks. No retraining.
        xt,yt = triples(fold)
        z = torch.cat([model(batch.to(device)).cpu() for batch in xt.split(96)])
        ok = (z.argmax(1)==yt).view(-1,3)
        out['three'] = acc(ok.flatten())
        out['all_three'] = acc(ok.all(1))
        for i in range(3):
            out[f'position{i+1}'] = acc(ok[:,i])
    return out


if __name__=='__main__':
    torch.set_num_threads(2)
    device = torch.device('cuda:0' if torch.cuda.is_available() else 'cpu')
    rows = []
    groups = defaultdict(list)
    for path in sorted((ROOT/'runs').glob('*/*.pt')):
        row = run(path,device)
        rows.append(row)
        groups[row['group'],row['model']].append(row)
    fields = list(dict.fromkeys(k for row in rows for k in row))
    with (ROOT/'stress.csv').open('w',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
    for key,part in sorted(groups.items()):
        print(key,len(part),{k:round(statistics.mean(r[k] for r in part),5)
                             for k in part[0] if k not in fields[:4]},flush=True)
