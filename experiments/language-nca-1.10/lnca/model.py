"""Causal decoder and synchronous cardinal-neighbour memory."""
import math, json
import torch
from torch import nn
import torch.nn.functional as F
from .tokens import VOCAB, ROOT

SIZES=json.loads((ROOT/'configs/sizes.json').read_text())

class Cell(nn.Module):
    def __init__(self):
        super().__init__()
        self.a=nn.Linear(192,64)
        self.b=nn.Linear(64,64)

    def forward(self,x,u):
        # B x 4 x 4 x 32. All neighbours read the same previous state.
        p=F.pad(x,(0,0,1,1,1,1))
        local=torch.cat((x,p[:,:4,1:5],p[:,1:5,2:],p[:,2:,1:5],p[:,1:5,:4],u),-1)
        proposal,gate=self.b(F.gelu(self.a(local))).chunk(2,-1)
        return torch.lerp(x,proposal.tanh(),gate.sigmoid())

class Block(nn.Module):
    def __init__(self,d,ff):
        super().__init__()
        self.r1=nn.RMSNorm(d,eps=1e-5)
        self.qkv=nn.Linear(d,3*d,bias=False)
        self.out=nn.Linear(d,d,bias=False)
        self.r2=nn.RMSNorm(d,eps=1e-5)
        self.up=nn.Linear(d,ff,bias=False)
        self.down=nn.Linear(ff,d,bias=False)

    def forward(self,x,co,si):
        b,n,d=x.shape
        q,k,v=self.qkv(self.r1(x)).reshape(b,n,3,d//32,32).permute(2,0,3,1,4).unbind(0)
        def rotate(t):
            a,c=t[...,::2],t[...,1::2]
            return torch.stack((a*co-c*si,a*si+c*co),-1).flatten(-2)
        co,si=co.to(q.dtype),si.to(q.dtype)
        y=F.scaled_dot_product_attention(rotate(q),rotate(k),v,is_causal=True)
        x=x+self.out(y.transpose(1,2).reshape(b,n,d))
        return x+self.down(F.gelu(self.up(self.r2(x))))

class Model(nn.Module):
    def __init__(self,size='1M'):
        super().__init__()
        self.size=size
        cfg=SIZES[size]
        d=cfg['d']
        assert d==32*cfg['h']
        self.emb=nn.Embedding(VOCAB,d)
        self.blocks=nn.ModuleList(Block(d,cfg['ff']) for _ in range(cfg['l']))
        self.norm=nn.RMSNorm(d,eps=1e-5)
        self.inject=nn.Linear(d,32,bias=False)
        self.observe=nn.Linear(32,d,bias=False)
        self.cell=Cell()
        phase=torch.arange(512)[:,None]*10000.**(-torch.arange(0,32,2)/32)
        self.register_buffer('co',phase.cos(),persistent=False)
        self.register_buffer('si',phase.sin(),persistent=False)
        for mod in self.modules():
            if isinstance(mod,nn.Embedding) or isinstance(mod,nn.Linear) and mod.bias is None:
                nn.init.normal_(mod.weight,std=0.02)
        for b in self.blocks:
            for m in (b.out,b.down):
                nn.init.normal_(m.weight,std=0.02/math.sqrt(2*cfg['l']))
        assert sum(t.numel() for t in self.parameters())==cfg['n']
        self.recompute=False

    def forward(self,ids,corner=None):
        n=ids.shape[1]
        assert 0<n<=512
        x=self.emb(ids)
        if corner is not None:
            x=torch.cat((x[:,:-1],x[:,-1:]+self.observe(corner).unsqueeze(1)),1)
        for b in self.blocks:
            if self.recompute and self.training:
                from torch.utils.checkpoint import checkpoint
                x=checkpoint(b,x,self.co[:n],self.si[:n],use_reentrant=False)
            else:
                x=b(x,self.co[:n],self.si[:n])
        return self.norm(x)

    def logits(self,h):
        return F.linear(h,self.emb.weight)

    def step(self,x,h,ticks=7,frames=None,block=False):
        if ticks not in (1,4,7,14):raise ValueError('Unsupported tick budget')
        with torch.autocast(h.device.type,enabled=False):
            if x is None:
                x=h.new_zeros((len(h),4,4,32),dtype=torch.float32)
            injection=F.pad(self.inject(h.float())[:,None,None],(0,0,0,3,0,3))
            zeros=torch.zeros_like(x)
            for j in range(ticks):
                x=self.cell(x,injection if j==0 else zeros)
                if block:
                    x=x.clone()
                    x[:,3,3]=0
                if frames is not None:frames.append(x.detach().clone())
        return x

def census():
    with torch.device('meta'):
        for k,cfg in SIZES.items():
            m=Model(k)
            yield dict(size=k,parameters=sum(p.numel() for p in m.parameters()),state_fp32=2048,
                       weights_bytes=cfg['n']*4,kv_512_fp32=2*512*cfg['d']*cfg['l']*4)
