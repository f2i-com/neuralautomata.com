"""One Transformer reader, shared by all context policies."""
from pathlib import Path
from math import pi, cos
import json
import time
import torch
from torch import nn
from torch.nn import functional as F

HERE = Path(__file__).resolve().parent
PEOPLE, FIELDS, VALUES = 6, 5, 24
UNKNOWN, QUERY = VALUES, VALUES+1
K, W, HEADS, DEPTH = 40, 64, 4, 4
BATCH, STEPS, SEED = 192, 4500, 432901


class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.qkv = nn.Linear(W, 3*W)
        self.out = nn.Linear(W, W)
        self.norm = nn.LayerNorm(W)
        self.ff = nn.Sequential(nn.LayerNorm(W), nn.Linear(W, W*2), nn.GELU(), nn.Linear(W*2, W))

    def forward(self, x):
        b, t = x.shape[:2]
        q, k, v = self.qkv(self.norm(x)).view(b, t, 3, HEADS, W//HEADS).transpose(1, 3).unbind(2)
        update = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        x = x+self.out(update.transpose(1, 2).reshape(b, t, W))
        return x+self.ff(x)


class Reader(nn.Module):
    """Each token encodes one fact triple. The last token carries a blank value."""
    def __init__(self):
        super().__init__()
        self.person = nn.Embedding(PEOPLE, W)
        self.field = nn.Embedding(FIELDS, W)
        self.value = nn.Embedding(VALUES+2, W)
        self.position = nn.Parameter(torch.randn(K+1, W)*0.25)
        self.blocks = nn.Sequential(*(Block() for _ in range(DEPTH)))
        self.head = nn.Sequential(nn.LayerNorm(W), nn.Linear(W, VALUES+1))

    def forward(self, x):
        p, f, v = x.unbind(-1)
        z = self.person(p)+self.field(f)+self.value(v)+self.position
        return self.head(self.blocks(z)[:, -1])


def batch(rng):
    """Online examples. Each fresh context has distinct keys, repeats or both."""
    d = rng.device
    def randint(maximum, n=1):
        return torch.randint(maximum, (BATCH, n), device=d, generator=rng)
    r = torch.arange(K, device=d)[None, :]
    n = PEOPLE*FIELDS
    keys = randint(n, K)
    # Some sequences start with a fully shuffled table and get up to 10 edits.
    ordered = torch.rand(BATCH, n, device=d, generator=rng).argsort(dim=1)
    count = randint(K+1)
    mixed = randint(2)==0
    length = torch.where(mixed, torch.minimum(count+20, count.new_full((), K)), count)
    offset = r-K+length
    valid = offset >= 0
    keys = torch.where(mixed & (offset < n), ordered.gather(1, offset.clamp(0,n-1)), keys)
    labels = randint(PEOPLE, K)+(keys%FIELDS-1).clamp(min=0)*PEOPLE
    # Random keys and sampled keys both appear. Never expose the target index.
    idx = K-1-(randint(K) % length.clamp(min=1))
    ask = torch.where(randint(4)==0, randint(n), keys.gather(1,idx))
    last = torch.where((ask==keys)&valid,r,-1).amax(dim=1, keepdim=True)
    correct = torch.where(last<0, UNKNOWN, labels.gather(1,last.clamp(min=0)))
    q = torch.cat((torch.where(valid, keys, 0),ask), dim=1)
    v = torch.cat((torch.where(valid, labels, UNKNOWN), torch.full_like(ask, QUERY)), dim=1)
    return torch.stack((q//FIELDS,q%FIELDS,v),dim=-1),correct.flatten()


def train(device, seed=SEED, log=True):
    torch.manual_seed(seed)
    torch.set_num_threads(2)
    rng = torch.Generator(device=device).manual_seed(seed+1)
    reader = Reader().to(device)
    params = sum(p.numel() for p in reader.parameters())
    opt = torch.optim.AdamW(reader.parameters(),lr=0.001,weight_decay=0.02,fused=device.type=='cuda')
    report = dict(seed=seed, steps=STEPS, batch=BATCH, parameters=params, development=[])
    if log:
        print('Training', params, 'parameters on', device, flush=True)
    start=time.perf_counter()
    for step in range(1, STEPS+1):
        x,y = batch(rng)
        opt.zero_grad(set_to_none=True)
        opt.param_groups[0]['lr'] = .0015*min(step/100,1)*(.1+.9*(1+cos(pi*step/STEPS))/2)
        loss=F.cross_entropy(reader(x),y)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(reader.parameters(),1.)
        opt.step()
        if step%500==0 or step==100:
            with torch.no_grad():
                g = torch.Generator(device=device).manual_seed(90615)
                correct=0
                for _ in range(20):
                    a,b = batch(g)
                    correct += reader(a).argmax(-1).eq(b).sum()
                record = dict(step=step,correct=int(correct),total=20*BATCH)
                report['development'].append(record)
                if log:
                    print(step, 'dev accuracy', round(100*int(correct)/(20*BATCH),3),
                          'elapsed', round(time.perf_counter()-start,1), flush=True)
    return reader.cpu().eval(), report


if __name__=='__main__':
    import argparse
    ap=argparse.ArgumentParser()
    ap.add_argument('--cpu', action='store_true')
    opts=ap.parse_args()
    device=torch.device('cuda' if torch.cuda.is_available() and not opts.cpu else 'cpu')
    model, report=train(device)
    torch.save(model.state_dict(), HERE/'local.pt')
    (HERE/'training.json').write_text(json.dumps(report,indent=2)+'\n')
