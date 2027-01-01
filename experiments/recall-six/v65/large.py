"""Recall 6.5 scale study. Grow the project's own 6.3 network without external weights."""
import json,hashlib,sys,math
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from tokenizers import Tokenizer
LAB=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(LAB/'v61/eval'))
from backend import Packed
D,N,H,M,V=1280,14,20,4096,4096
COUNT=249073920
BYTES={'fp32':COUNT*4,'trit-128':62546944,'q4-128':132449280}
def digest(path):
    with open(path,'rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
class Norm(nn.Module):
    def __init__(self):
        super().__init__();self.scale=nn.Parameter(torch.ones(D))
    def forward(self,x):return F.rms_norm(x,(D,),self.scale.to(x.dtype),eps=1e-5)

class Projection(nn.Linear):
    """The latent weights stay trainable while the forward path uses the packed grid."""
    blend=0.
    def forward(self,x):
        w=self.weight
        if self.blend:
            with torch.no_grad():
                levels=(w.reshape(-1,128)/self.scale).round_().clamp_(-1,1)
                delta=levels.mul_(self.scale).view_as(w).sub_(w).mul_(self.blend)
            w=w+delta
        return F.linear(x,w)
class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.a=Norm();self.qkv=Projection(D,3*D,False);self.mix=Projection(D,D,False)
        self.b=Norm();self.expand=Projection(D,M,False);self.reduce=Projection(M,D,False)
        self.drop=nn.Dropout(.025)
    def forward(self,x,c,s):
        b,t,_=x.shape
        q,k,v=self.qkv(self.a(x)).view(b,t,3,H,64).permute(2,0,3,1,4).unbind()
        def rot(z):
            u,w=z[...,::2],z[...,1::2]
            return torch.stack([u*c-w*s,u*s+w*c],-1).flatten(-2).to(z.dtype)
        a=F.scaled_dot_product_attention(rot(q),rot(k),v,is_causal=True)
        x=x+self.drop(self.mix(a.transpose(1,2).reshape(b,t,D)))
        return x+self.drop(self.reduce(F.relu(self.expand(self.b(x)))))
class Wide(nn.Module):
    def __init__(self):
        super().__init__()
        self.token=nn.Embedding(V,D);self.blocks=nn.ModuleList(Block() for _ in range(N))
        self.final=Norm();self.read=Projection(D,V,False)
        a=torch.arange(256)[:,None]*(1000**(-torch.arange(0,64,2)/64))
        self.register_buffer('cos',a.cos(),persistent=False)
        self.register_buffer('sin',a.sin(),persistent=False)
    def forward(self,x,i,j):
        t=x.shape[1];h=self.token(x)
        if torch.is_autocast_enabled():h=h.bfloat16()
        for layer in self.blocks:h=layer(h,self.cos[:t],self.sin[:t])
        return self.read(self.final(h[i,j]))

@torch.no_grad()
def expand(teacher,net):
    # Duplicate inputs with complementary gains. This breaks gradient symmetry
    # without changing logits before optimisation. Each new block starts as identity.
    device=net.token.weight.device
    d=torch.arange(D,device=device)%640
    f=torch.arange(M//2,device=device).remainder(1880).repeat(2)
    def grow(v,out,idx_in,idx_out=None):
        z=v.weight
        if idx_out is not None:z=z[idx_out]
        z=z[:,idx_in]
        counts=torch.bincount(idx_in)
        z=z/(counts[idx_in].float()*.5)
        frac=.75+.012*torch.randn_like(z[:,:z.shape[1]//2])
        out.weight.copy_(z*torch.cat((frac,1-frac),1))
    net.token.weight.copy_(teacher.token.weight[:,d])
    net.final.scale.copy_(teacher.final.scale[d])
    grow(teacher.read,net.read,d)
    i=0
    for j,dst in enumerate(net.blocks):
        src=teacher.blocks[i]
        dst.a.scale.copy_(src.a.scale[d]);dst.b.scale.copy_(src.b.scale[d])
        grow(src.qkv,dst.qkv,d,torch.cat([d,d+640,d+1280]))
        grow(src.mix,dst.mix,d,d)
        grow(src.expand,dst.expand,d,f)
        grow(src.reduce,dst.reduce,f,d)
        if j in (3,7,11):
            dst.mix.weight.zero_();dst.reduce.weight.zero_()
        else:i+=1
    assert i==11

@torch.no_grad()
def paired_grid(w):
    # Two correlated half-inputs can represent a balanced base-three sum.
    # The first projection holds the coarse digit. The other carries a residual.
    # This is a custom initialization for this duplicated-width architecture.
    a,b=w.chunk(2,dim=1)
    z=(a+b).reshape(len(w),-1,128)
    fine=(z.square().mean(-1,keepdim=True).sqrt()*.61).clamp_min_(1.e-10)
    for _ in range(3):
        k=(z/fine).round_().clamp_(-4,4)
        fine=((z*k).sum(-1,keepdim=True)/k.square().sum(-1,keepdim=True).clamp_min_(1)).clamp_min_(1.e-10)
    coarse=3*fine
    first=(z/coarse).round_().clamp_(-1,1)
    second=((z-coarse*first)/fine).round_().clamp_(-1,1)
    scales=torch.cat([coarse,fine],dim=1).reshape(-1,1)
    digits=torch.cat([first,second],dim=1).reshape(-1,128)
    return scales,digits
@torch.no_grad()
def enable_ternary(net):
    for layer in net.modules():
        if isinstance(layer,Projection):
            w=layer.weight
            scale,q=paired_grid(w)
            layer.register_buffer('scale',scale)
            a,b=w.chunk(2,dim=1)
            z=(a+b).reshape(len(w),-1,128)
            target=(scale*q).view_as(w)
            # Keep latent values close to switching boundaries, including
            # the newly inserted residual branches with very small scales.
            residual=(z-(target.chunk(2,1)[0]+target.chunk(2,1)[1]).view_as(z))
            latent=target.reshape(-1,128)+residual.reshape(-1,128).view(len(w),-1,128).repeat(1,2,1).reshape(-1,128)*.48
            w.copy_(latent.view_as(w))
            layer.blend=1.
def ramp(net,f):
    for layer in net.modules():
        if isinstance(layer,Projection):layer.blend=1.
@torch.no_grad()
def load_training(net,folder):
    meta=json.loads((folder/'writer.json').read_text())
    assert meta['format']=='fp32' and digest(folder/'recall.bin')==meta['sha256']
    with (folder/'recall.bin').open('rb') as f:
        for p in net.parameters():
            p.copy_(torch.from_numpy(np.fromfile(f,'<f4',p.numel())).view_as(p))
        assert not f.read(1)

def trits(q):
    # Five digits per byte, block padded with two leading zero digits.
    v=np.pad(q.astype(np.int8)+1,((0,0),(0,2)))
    return (v.reshape(-1,26,5).astype(np.int16)@np.array([1,3,9,27,81],np.int16)).astype('u1')
@torch.no_grad()
def export(net,folder,summary,kind):
    folder.mkdir(parents=True,exist_ok=True)
    path=folder/'recall.bin'
    if (folder/'writer.json').exists():raise FileExistsError(folder)
    modules=dict(net.named_modules())
    with path.open('wb') as f:
        def put(z):z.detach().cpu().numpy().astype('<f4',copy=False).tofile(f)
        for name,w in net.named_parameters():
            if kind=='fp32' or w.ndim==1:put(w);continue
            if kind=='q4-128':
                x=w.reshape(-1,128)
                scale=x.abs().amax(1,keepdim=True).clamp_min_(1e-10)/7
                for _ in range(3):
                    q=(x/scale).round_().clamp_(-8,7)
                    scale=((q*x).sum(1,keepdim=True)/q.square().sum(1,keepdim=True).clamp_min_(1)).clamp_min_(1e-10)
                put(scale)
                q=(x/scale).round_().clamp_(-8,7).add_(8).byte()
                (q[:,::2]+16*q[:,1::2]).cpu().numpy().tofile(f)
            elif name=='token.weight':
                scale=w.abs().amax(1,keepdim=True).clamp_min_(1e-10)/127
                put(scale);(w/scale).round_().clamp_(-127,127).to(torch.int8).cpu().numpy().tofile(f)
            else:
                layer=modules[name.removesuffix('.weight')]
                if hasattr(layer,'scale'):
                    s=layer.scale;q=(w.reshape(-1,128)/s).round_().clamp_(-1,1)
                else:s,q=paired_grid(w)
                put(s);trits(q.cpu().numpy()).tofile(f)
    assert path.stat().st_size==BYTES[kind],(kind,path.stat().st_size)
    sha=digest(path)
    (folder/'writer.json').write_text(json.dumps(dict(summary,format=kind,sha256=sha),indent=2)+'\n')
    print('Export',kind,path.stat().st_size,sha,flush=True)
