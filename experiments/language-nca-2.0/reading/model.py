"""Four encoder and two causal cross-attending decoder blocks, with typed reading heads."""
import math
from pathlib import Path
import torch
from torch import nn
from torch.nn import functional as F
from .schema import *
class Norm(nn.Module):
    def __init__(self,d):
        super().__init__()
        self.weight=nn.Parameter(torch.ones(d))
    def forward(self,x):
        return F.rms_norm(x,(x.size(-1),),self.weight,eps=1e-5)
def linear(a,b):return nn.Linear(a,b,bias=False)
class Attention(nn.Module):
    def __init__(self,d):
        super().__init__()
        self.q=linear(d,d); self.k=linear(d,d); self.v=linear(d,d); self.out=linear(d,d)
    def forward(self,x,m,mask=None,causal=False):
        def h(a):return a.view(a.size(0),a.size(1),4,-1).transpose(1,2)
        z=F.scaled_dot_product_attention(h(self.q(x)),h(self.k(m)),h(self.v(m)),attn_mask=mask,is_causal=causal)
        return self.out(z.transpose(1,2).reshape_as(x))
class Block(nn.Module):
    def __init__(self,d,f,dec):
        super().__init__()
        self.n1=Norm(d);self.att=Attention(d)
        if dec:self.n2=Norm(d);self.cross=Attention(d)
        self.n3=Norm(d); self.up=linear(d,f);self.down=linear(f,d)
        self.drop=nn.Dropout(.1)
    def forward(self,x,mask,m=None):
        h=self.n1(x)
        x=x+self.drop(self.att(h,h,mask if m is None else None,m is not None))
        if m is not None:x=x+self.drop(self.cross(self.n2(x),m,mask))
        return x+self.drop(self.down(F.relu(self.up(self.n3(x)))))
class Cells(nn.Module):
    """16 x 16 four-neighbour diffusion of encoded facts, preserving state by residual updates."""
    def __init__(self):
        super().__init__()
        self.write=linear(64,64);self.update=linear(128,64);self.read=linear(64,64)
    def forward(self,rows,query,mask,ticks=2):
        x=self.write(rows)*mask.unsqueeze(-1)
        for _ in range(ticks):
            g=x.view(-1,16,16,64)
            pad=F.pad(g,(0,0,1,1,1,1))
            avg=(pad[:,:16,1:17]+pad[:,2:,1:17]+pad[:,1:17,:16]+pad[:,1:17,2:]).reshape_as(x)*.25
            x=(x+.20*self.update(torch.cat((x,avg),-1)).tanh())*mask.unsqueeze(-1)
        return (x@self.read(query).unsqueeze(2)).squeeze(-1).masked_fill(~mask,-50)
class Reader(nn.Module):
    def __init__(self,size):
        super().__init__()
        d,f=SIZE[size]
        self.d=d;self.f=f;self.size=size
        self.emb=nn.Embedding(VOCAB,d)
        nn.init.normal_(self.emb.weight,0,d**-.5)
        self.enc=nn.ModuleList(Block(d,f,False) for _ in range(4))
        self.en=Norm(d)
        self.dec=nn.ModuleList(Block(d,f,True) for _ in range(2))
        self.dn=Norm(d)
        self.head=linear(d,sum(HEADS));self.span=linear(d,4)
        self.cells=Cells()
        a=torch.arange(512).float()[:,None]*torch.exp(-math.log(10000)*torch.arange(0,d,2)/d)
        self.register_buffer('pos',torch.stack([a.sin(),a.cos()],2).flatten(1),persistent=False)
        assert abs(sum(p.numel() for p in self.parameters())/int(size[:-1])/1e6-1)<=.02
    def embed(self,x):return self.emb(x)*math.sqrt(self.d)+.25*self.pos[:x.size(1)]
    def encode(self,x):
        h=self.embed(x)
        mask=x.ne(0)[:,None,None,:]
        for block in self.enc:h=block(h,mask)
        return self.en(h),mask
    def decode(self,m,mask,t):
        y=self.embed(t)
        for block in self.dec:y=block(y,mask,m)
        return F.linear(self.dn(y),self.emb.weight)
    def forward(self,x,y):
        h,mask=self.encode(x)
        return self.head(h[:,0]).split(HEADS,1),self.span(h),self.decode(h,mask,y)
    def counts(self):
        parts={k:sum(p.numel() for p in module.parameters()) for k,module in self.named_children()}
        total=sum(parts.values())
        return dict(size=self.size,width=self.d,ffn=self.f,modules=parts,total=total,trainable=sum(p.numel() for p in self.parameters() if p.requires_grad),
                    graph=total-parts['cells'],grid=total,hybrid=total)
if __name__=='__main__':
    for size in SIZE:print(Reader(size).counts())
