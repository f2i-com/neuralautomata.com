"""Train one word-level evidence and decision model per focused argument pair."""
import argparse,collections
import numpy as np
import torch
import torch.nn.functional as F
from torch import nn
from reports110 import REG,stream
from lnca.tokens import GROUPS
from lnca.io import ROOT,write,digest
from train18 import SCALARS,TOKEN
from train19 import Features,LOCAL,context,TYPES

WIDE=[0,-3,3,-6,6]
FAR=[0,-6,6,-12,12]
STEP,BATCH=1520,128
SEEDS=[11,23,47]
TAGS={v:3+i for i,f in enumerate(TYPES) for v in GROUPS[f]}
CUTS={'.':5,';':5,':':4,'but':4,'whereas':4,'while':4,'yet':4,'and':3,'though':3,'although':3,',':2}

def encode(words,registry):
    names={k.casefold():v for k,v in registry.items()}
    args=[]
    slots={}
    for j,w in enumerate(words):
        key=w.casefold()
        if key in names:
            args.append((j,names[key],1))
            slots[key]='P0'
        elif key in SCALARS:
            value=SCALARS[key]
            args.append((j,value,TAGS[value]))
            slots[key]='P2'
    return args,slots

def marks(words,args,focus):
    # Each occurrence contributes one word feature plus two location indicators.
    n=len(words)
    a,b=args[2*focus:2*focus+2]
    role=[1 if j<a[0] else 2 if j<b[0] else 3 for j in range(n)]
    zone=[14]*n
    if len(args)>2:
        left,right=args[1][0],args[2][0]
        split=max(range(left+1,right),key=lambda j:CUTS.get(words[j].casefold(),0),default=right)
        zone=[15+focus*2+int(j>=split) for j in range(n)]
    for k,(j,_,typ) in enumerate(args):
        role[j]=3+(1+k%2 if typ==1 else typ)+(5 if k//2!=focus else 0)
    return role,zone

class Head(nn.Module):
    def __init__(self):
        super().__init__()
        self.word=nn.Linear(466,80)
        self.local=nn.Linear(80*len(LOCAL),104)
        self.wide=nn.Linear(104*len(WIDE),88)
        self.far=nn.Linear(88*len(FAR),72)
        self.tag=nn.Linear(160,2)
        self.hidden=nn.Linear(264,112)
        self.out=nn.Linear(112,11)
    def forward(self,x,m):
        live=m[:,:,0:1].ne(0)
        p=F.one_hot(m,19).sum(2)[:,:,1:].float()*3
        w=self.word(torch.cat([x,p],-1)).relu()*live
        a=self.local(context(w,LOCAL)).relu()*live
        b=self.wide(context(a,WIDE)).relu()*live
        c=self.far(context(b,FAR)).relu()*live
        tags=self.tag(torch.cat([b,c],-1))
        z=torch.cat([v.amax(1) for v in (a,b,c)],-1)
        return self.out(self.hidden(z).relu()),tags

def load(seed=11):
    head=Head()
    with np.load(ROOT/f'weights/writer110-{seed}.npz',allow_pickle=False) as f:
        head.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return head.eval()

def prepare(lex,seed,device):
    n=STEP*BATCH
    data=np.zeros((n,80,5),np.int16)
    targets=[]
    lut={}
    size=0
    for reports,(words,labels) in enumerate(stream(seed,n),1):
        args,mapping=encode(words,REG)
        assert len(args)==len(labels)*2,words
        sequence=[]
        for w in words:
            key=w.casefold()
            slot=mapping.get(key)
            if slot:key='<'+slot+'>'
            if key not in lut:lut[key]=(len(lut)+1,w,{w:slot} if slot else {})
            sequence.append(lut[key][0])
        size=max(size,len(sequence))
        for j,d in enumerate(labels):
            i=len(targets)
            row=data[i,:len(words)]
            row[:,0]=sequence
            row[:,1],row[:,2]=marks(words,args,j)
            row[d['claim'],3]=1
            row[d['cue'],4]=1
            targets.append([d['status'],d['field'],d['reverse']])
            if len(targets)==n:break
        if len(targets)==n:break
    lex.extract([(w,mapping) for _,w,mapping in lut.values()])
    bank=np.stack([np.zeros(448,np.float32),*(lex.cache[k] for k in lut)])
    y=np.array(targets,np.int64)
    counts=[dict(collections.Counter(int(t) for t in col)) for col in y.T]
    print('Prepared',seed,reports,size,bank.shape,flush=True)
    return reports,counts,[torch.as_tensor(v,device=device) for v in (bank,data[:,:size],y)]

def train(lex,seed,device):
    torch.manual_seed(seed)
    reports,counts,(bank,data,y)=prepare(lex,seed,device)
    model=Head().to(device)
    opt=torch.optim.AdamW(model.parameters(),lr=.0018,weight_decay=.01)
    sch=torch.optim.lr_scheduler.CosineAnnealingLR(opt,STEP,eta_min=.00008)
    weight=torch.tensor([1.5,4.],device=device)
    hist=[]
    for step in range(STEP):
        s=slice(step*BATCH,(step+1)*BATCH)
        batch=data[s].long()
        z,t=model(F.dropout(bank[batch[:,:,0]],.045),batch[:,:,1:3])
        kind,field,order=y[s].unbind(1)
        direction=F.binary_cross_entropy_with_logits(z[:,10],order.clamp_min(0).float(),reduction='none')
        loss=F.cross_entropy(z[:,:3],kind)+F.cross_entropy(z[:,3:10],field)
        loss+=.8*(direction*(order>=0)).sum()/(order>=0).sum().clamp_min(1)
        tags=F.binary_cross_entropy_with_logits(t,batch[:,:,3:].float(),reduction='none',pos_weight=weight)
        live=batch[:,:,0].ne(0)
        loss+=1.4*(tags.sum(-1)*live).sum()/live.sum()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step();sch.step()
        if (step+1)%190==0:hist.append([step+1,loss.item()])
    path=ROOT/f'weights/writer110-{seed}.npz'
    np.savez(path,**{k:v.cpu().numpy() for k,v in model.state_dict().items()})
    write(ROOT/f'results/fit-writer110-{seed}.json',dict(seed=seed,batch=BATCH,steps=STEP,reports=reports,
          counts=counts,loss=hist,parameters=sum(t.numel() for t in model.parameters()),sha=digest(path)))
    print(seed,counts,hist[-1],flush=True)

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--seeds',nargs='+',type=int,default=SEEDS)
    cli.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    args=cli.parse_args()
    torch.set_num_threads(2)
    lex=Features()
    for seed in args.seeds:train(lex,seed,args.device)
