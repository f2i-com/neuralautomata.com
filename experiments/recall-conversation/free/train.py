"""Train only from local English dialogues, starting from random PyTorch weights."""
import argparse
import base64
import json
import random
import time
import torch
from torch import nn
from torch.nn import functional as F
from corpus import ROOT, base, invented, varied, tokenize

DIM,DEPTH,HEADS,FF=96,3,4,224
WINDOW,RESPONSE=72,34
SEED=65043
def prompts(seed,expanded=True):
    rng=random.Random(seed)
    chats=[*base(rng),*invented(rng)]
    if expanded: chats+=list(varied(rng))
    extra=json.loads((ROOT/'extra.json').read_text(encoding='utf8'))
    chats+=extra*3
    rows=[]
    for chat in chats:
        assert len(chat)%2==0,chat
        history=[]
        for i in range(0,len(chat),2):
            user=tokenize(chat[i])[-28:]
            reply=tokenize(chat[i+1])[:RESPONSE-1]+['<end>']
            prefix=(history+['<u>',*user,'<a>'])[-(WINDOW-RESPONSE):]
            # Weight the final, context-dependent turn most heavily.
            if i+2==len(chat) or len(chat)>2 and rng.random()<.22:
                rows.append((prefix,reply))
            history=prefix+reply
    vocab=['<pad>','<unk>']+sorted({w for row in rows for line in row for w in line})
    return rows,vocab,len(chats)


def data(rows,vocab):
    idx={w:i for i,w in enumerate(vocab)}
    X=torch.zeros(len(rows),WINDOW,dtype=torch.long)
    pos=torch.zeros(len(rows),1,dtype=torch.long)
    Y=torch.full((len(rows),RESPONSE),-100,dtype=torch.long)
    for i,(prompt,reply) in enumerate(rows):
        line=prompt+reply[:-1]
        X[i,:len(line)]=torch.tensor([idx[w] for w in line])
        pos[i]=len(prompt)-1
        Y[i,:len(reply)]=torch.tensor([idx[w] for w in reply])
    return X,pos,Y


class Norm(nn.Module):
    def __init__(self):
        super().__init__()
        self.scale=nn.Parameter(torch.ones(DIM))
    def forward(self,x):
        return self.scale*x*torch.rsqrt(x.square().mean(-1,keepdim=True)+1e-5)


class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.a=Norm()
        self.b=Norm()
        self.qkv=nn.Linear(DIM,3*DIM,bias=False)
        self.mix=nn.Linear(DIM,DIM,bias=False)
        self.expand=nn.Linear(DIM,FF,bias=False)
        self.reduce=nn.Linear(FF,DIM,bias=False)
        self.dropout=nn.Dropout(.07)
        angles=torch.arange(WINDOW)[:,None]*(1000**(-torch.arange(0,DIM//HEADS,2)/(DIM//HEADS)))
        self.register_buffer('co',angles.cos(),persistent=False)
        self.register_buffer('si',angles.sin(),persistent=False)
    def rotary(self,x):
        a=x[...,::2];b=x[...,1::2]
        c=self.co[:x.size(2)];s=self.si[:x.size(2)]
        return torch.stack((a*c-b*s,a*s+b*c),dim=-1).flatten(-2).to(x.dtype)
    def forward(self,x):
        n,t,d=x.shape
        q,k,v=self.qkv(self.a(x)).view(n,t,3,HEADS,DIM//HEADS).permute(2,0,3,1,4)
        a=F.scaled_dot_product_attention(self.rotary(q),self.rotary(k),v,is_causal=True)
        x=x+self.dropout(self.mix(a.transpose(1,2).reshape(n,t,d)))
        return x+self.dropout(self.reduce(F.relu(self.expand(self.b(x)))))


class Language(nn.Module):
    def __init__(self,n):
        super().__init__()
        self.token=nn.Embedding(n,DIM)
        self.blocks=nn.Sequential(*(Block() for _ in range(DEPTH)))
        self.final=Norm()
        self.read=nn.Linear(DIM,n,bias=False)
    def forward(self,idx,positions=None):
        x=self.blocks(self.token(idx))
        if positions is not None:
            x=x[torch.arange(len(idx),device=x.device)[:,None],positions+torch.arange(RESPONSE,device=x.device)]
        return self.read(self.final(x))


def export(model,config):
    weights={}
    for key,t in model.state_dict().items():
        scale=float(t.abs().max())/127
        values=(t/scale).round().clamp(-127,127).to(torch.int8)
        weights[key]=[scale,base64.b64encode(values.numpy().tobytes()).decode('ascii')]
    with (ROOT/'weights.mjs').open('w',encoding='utf8',newline='\n') as f:
        f.write('// Generated from random initialisation by train.py\n')
        for key,value in [('config',config),('weights',weights)]:
            f.write('export const '+key+'='+json.dumps(value,ensure_ascii=False,separators=(',',':'))+';\n')


def run(seed,steps,device,expanded=True):
    torch.set_num_threads(2)
    torch.manual_seed(seed)
    rows,vocab,count=prompts(seed,expanded)
    model=Language(len(vocab)).to(device)
    meta=dict(seed=seed,steps=steps,dialogues=count,examples=len(rows),unique=len({tuple(r) for _,r in rows}),
              dim=DIM,depth=DEPTH,heads=HEADS,ff=FF,context=WINDOW,response=RESPONSE,
              parameters=sum(p.numel() for p in model.parameters()))
    print(meta,len(vocab),flush=True)
    meta['lex']=' '.join(vocab)
    x,pos,y=[t.to(device) for t in data(rows,vocab)]
    opt=torch.optim.AdamW(model.parameters(),lr=.0025,weight_decay=.02)
    scheduler=torch.optim.lr_scheduler.OneCycleLR(opt,max_lr=.0025,total_steps=steps,pct_start=.08)
    start=time.time()
    for i in range(steps):
        idx=torch.randint(len(rows),(96,),device=device)
        inputs=x[idx]
        # Input dropout exposes the unknown-word token without an external dictionary.
        noise=(torch.rand(inputs.shape,device=device)<.035)&(inputs>=2)
        inputs=inputs.masked_fill(noise,1)
        opt.zero_grad(set_to_none=True)
        with torch.autocast('cuda',dtype=torch.bfloat16,enabled=device.startswith('cuda')):
            logits=model(inputs,pos[idx])
            loss=F.cross_entropy(logits.reshape(-1,len(vocab)),y[idx].flatten())
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1)
        opt.step();scheduler.step()
        if (i+1)%300==0 or i+1==steps:
            print(i+1,float(loss.detach()),time.time()-start,flush=True)
    export(model.cpu().eval(),meta)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--steps',type=int)
    p.add_argument('--original',action='store_true')
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--seed',type=int,default=SEED)
    args=p.parse_args()
    run(args.seed,args.steps or (2900 if args.original else 3800),args.device,not args.original)
