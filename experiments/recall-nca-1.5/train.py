"""Train a name-blind text reader and a shared source-conditioned memory rule."""
import argparse, hashlib, json, time
from pathlib import Path
import torch
from torch import nn
import torch.nn.functional as F
from language import VOC, MAX, examples, encode

ROOT=Path(__file__).resolve().parent

class Text(nn.Module):
    def __init__(self):
        super().__init__()
        self.emb=nn.Embedding(len(VOC),20,padding_idx=0)
        self.hidden=nn.Linear(20*7,64)
        self.tag=nn.Linear(64,4)
        self.cls=nn.Linear(64,10)

    def forward(self,x):
        e=F.pad(self.emb(x),(0,0,3,3))
        h=self.hidden(e.unfold(1,7,1).transpose(-1,-2).flatten(-2)).relu()
        scores=self.cls((h*(x!=0).unsqueeze(-1)).amax(1))
        return self.tag(h),scores[:,:4],scores[:,4:]


class Cell(nn.Module):
    """Train the local update on one addressed field and an eight-source history."""
    def __init__(self):
        super().__init__()
        self.controller=nn.Sequential(nn.Linear(4,12),nn.Tanh(),nn.Linear(12,2),nn.Hardsigmoid())
        self.candidate=nn.Linear(1,1)
        self.status=nn.Sequential(nn.Linear(1,16),nn.Tanh(),nn.Linear(16,2))
    def gates(self):
        return self.controller(torch.eye(4,device=self.candidate.weight.device))
    def read(self,m):
        x=m.sum(1).clamp(0,1)
        return torch.cat([self.candidate(x.unsqueeze(-1)).squeeze(-1),self.status(x.sum(-1,keepdim=True))],-1)
    def forward(self,act,source,obj):
        bank=obj.new_zeros(len(obj),8,28)
        gates=self.gates()[act]
        states=[]
        for (w,e),s,v in zip((row.unbind(-1) for row in gates.unbind(1)),source.unbind(1),obj.unbind(1)):
            bank=bank+s[:,:,None]*(w[:,None,None]*v[:,None,:]-e[:,None,None]*bank)
            states.append(bank)
        return self.read(bank),torch.stack(states,1)


def textdata(seed,n,split):
    xs=[];ys=[];labels=[]
    for sentence,roles,a,r in examples(seed,n,split):
        x=encode(sentence)
        xs.append(x+[0]*(MAX-len(x)))
        ys.append(roles+[-100]*(MAX-len(x)))
        labels.append([a,r])
    return torch.tensor(xs),torch.tensor(ys),torch.tensor(labels)


def sequences(seed,n):
    gen=torch.Generator().manual_seed(seed)
    def rnd(hi,*shape):return torch.randint(hi,shape,generator=gen)
    act=torch.tensor([0,0,0,0,1,2,3])[rnd(7,n,10)]
    active=rnd(8,n,1)+1
    s=rnd(840,n,10)%active
    value=rnd(28,n,10)
    common=rnd(28,n,1)
    value=torch.where(rnd(10,n,10)<rnd(12,n,1),common,value)
    v=F.one_hot(value,28).float()*(act%2==0).unsqueeze(-1)
    src=F.one_hot(s,8).float()
    ref=torch.zeros(n,8,28)
    expected=[]
    for i in range(10):
        ids=torch.where(act[:,i]<2)[0]
        ref[ids,s[ids,i]]=v[ids,i]
        expected.append(ref.clone())
    chosen=ref.sum(1)>0
    labels=torch.where(chosen.sum(1)==1,chosen.float().argmax(1),28+(chosen.sum(1)>0).long())
    return act,src,v,torch.stack(expected,1),labels


def train(seed,device,out):
    torch.manual_seed(seed)
    t=Text().to(device);m=Cell().to(device)
    start=time.perf_counter()
    raw=textdata(72001,16384,0)
    raw_memory=sequences(73001,8192)
    digest=lambda rows:hashlib.sha256(b''.join(x.numpy().tobytes() for x in rows)).hexdigest()
    log=dict(seed=seed,torch=str(torch.__version__),device=str(device),text_digest=digest(raw),
             state_digest=digest(raw_memory),parameters=[sum(p.numel() for p in part.parameters()) for part in [t,m]])
    x,y,c=[k.to(device) for k in raw]
    acts,sources,objects,targets,label=[k.to(device) for k in raw_memory]
    opt=torch.optim.AdamW(t.parameters(),.009)
    for step in range(650):
        ids=torch.randint(len(x),(128,),device=device)
        tag,a,r=t(x[ids])
        loss=F.cross_entropy(tag.flatten(0,1),y[ids].flatten())+F.cross_entropy(a,c[ids,0])+F.cross_entropy(r,c[ids,1])
        opt.zero_grad(set_to_none=True);loss.backward();opt.step()
    opt=torch.optim.AdamW(m.parameters(),.035)
    for step in range(600):
        ids=torch.randint(len(label),(96,),device=device)
        logits,states=m(acts[ids],sources[ids],objects[ids])
        loss=F.cross_entropy(logits,label[ids])+3*(states-targets[ids]).square().sum((-2,-1)).mean()
        opt.zero_grad(set_to_none=True);loss.backward();opt.step()
    with torch.no_grad():
        a,b,c=[k.to(device) for k in textdata(72002,1200,1)]
        tags,act,rel=t(a)
        right=((tags.argmax(-1)==b)|(b==-100)).all(1)&(act.argmax(1)==c[:,0])&(rel.argmax(1)==c[:,1])
        log.update(validation=int(right.sum()),gates=m.gates().tolist())
        act,src,v,target,y=[k.to(device) for k in sequences(73002,1024)]
        pred,banks=m(act,src,v)
        log.update(memory_dev=int((pred.argmax(-1)==y).sum()),peak_error=float((banks-target).abs().max()))
    log['seconds']=time.perf_counter()-start
    stem=out/f'seed-{seed}'
    for net,key in [(t,'text'),(m,'memory')]:
        log[key]={k:v.detach().cpu().tolist() for k,v in net.named_parameters()}
    stem.with_suffix('.json').write_text(json.dumps(log,separators=(',',':'),allow_nan=False),encoding='utf8')
    print(seed,log['validation'],log['memory_dev'],log['gates'],round(log['seconds'],2),flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--out',default='runs')
    p.add_argument('--seeds',nargs='+',type=int,default=[0,1,2,3,4,5])
    args=p.parse_args()
    torch.set_num_threads(2)
    out=ROOT/args.out
    out.mkdir(exist_ok=True,parents=True)
    for seed in args.seeds:
        if (out/f'seed-{seed}.json').exists():raise SystemExit('Choose a fresh directory with --out')
        train(seed,args.device,out)
