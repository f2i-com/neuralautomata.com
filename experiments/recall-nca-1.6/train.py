"""Train 1.6's text model. Keep the cellular rule and object reader from 1.5 fixed."""
import argparse,hashlib,json,time
import torch
from torch import nn
import torch.nn.functional as F
from corpus import corpus,VOC,LENGTH,ROOT


class Parser(nn.Module):
    def __init__(self):
        super().__init__()
        self.emb=nn.Embedding(len(VOC),24,padding_idx=0)
        self.layer=nn.Linear(24*7,96)
        self.tags=nn.Linear(96,3)
        self.decision=nn.Linear(96,12)
    def forward(self,x):
        e=F.pad(self.emb(x),(0,0,3,3))
        z=e.unfold(1,7,1).transpose(-1,-2).flatten(-2)
        h=self.layer(z).relu()
        out=self.decision((h*(x!=0).unsqueeze(-1)).amax(1))
        return self.tags(h),out[:,:5],out[:,5:]


def batch(seed,n):
    x=[];tags=[];acts=[];rels=[]
    for tokens,roles,a,r in corpus(seed,n):
        x.append(tokens+[0]*(LENGTH-len(tokens)))
        tags.append(roles+[-100]*(LENGTH-len(tokens)))
        acts.append(a)
        rels.append(r)
    return [torch.tensor(t) for t in (x,tags,acts,rels)]


def fingerprint(b):
    return hashlib.sha256(b''.join(t.numpy().astype('<i4').tobytes() for t in b)).hexdigest()


def train(args):
    torch.set_num_threads(2)
    data=batch(61051,32768)
    validation=batch(61052,2048)
    digest=fingerprint(data)
    device=args.device
    x,y,a,r=[z.to(device) for z in data]
    out=ROOT/args.out
    out.mkdir(parents=True,exist_ok=True)
    for seed in args.seeds:
        path=out/f'seed-{seed}.json'
        if path.exists():raise FileExistsError('Choose another --out')
        torch.manual_seed(seed)
        model=Parser().to(device)
        opt=torch.optim.AdamW(model.parameters(),lr=.007)
        trace=[]
        start=time.perf_counter()
        for step in range(1050):
            ids=torch.randint(len(x),(128,),device=device)
            t,p,q=model(x[ids])
            loss=2*F.cross_entropy(t.flatten(0,1),y[ids].flatten())+F.cross_entropy(p,a[ids])+F.cross_entropy(q,r[ids])
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            if step%150==149:trace.append([step+1,loss.item()])
        with torch.no_grad():
            xx,yy,aa,rr=[z.to(device) for z in validation]
            t,p,q=model(xx)
            checks=[((t.argmax(2)==yy)|(yy==-100)).all(1),p.argmax(1)==aa,q.argmax(1)==rr]
            scores=[int(v.sum()) for v in checks+[torch.stack(checks).all(0)]]
        row=dict(seed=seed,seconds=time.perf_counter()-start,torch=str(torch.__version__),
                 device=torch.cuda.get_device_name(device) if device.startswith('cuda') else 'cpu',
                 params=sum(p.numel() for p in model.parameters()),train_digest=digest,
                 validation_digest=fingerprint(validation),trace=trace,validation=scores,
                 weights={k:v.detach().cpu().tolist() for k,v in model.named_parameters()})
        path.write_text(json.dumps(row,separators=(',',':'),allow_nan=False))
        print(seed,round(row['seconds'],3),row['params'],scores,flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--out',default='runs')
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--seeds',nargs='+',type=int,default=[0,1,2,3,4,5])
    train(p.parse_args())
