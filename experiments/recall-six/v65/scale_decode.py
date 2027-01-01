"""Decode the exact files used by SoftN. FP32 cache and sampling follow Recall 6."""
from pathlib import Path
from large import BYTES,LAB,N,D,H,M,V,digest,Packed
import torch,numpy as np,json
import torch.nn.functional as F
from tokenizers import Tokenizer

def load(stream,kind,device):
    def vector(n=D):
        return torch.from_numpy(np.fromfile(stream,'<f4',n)).to(device)
    def mat(n,d=D,embedding=False):
        if kind=='fp32':return vector(n*d).view(n,d)
        if embedding and kind=='trit-128':
            scale=vector(n)
            return scale[:,None]*torch.from_numpy(np.fromfile(stream,'i1',n*d)).to(device).view(n,d)
        groups=n*d//128
        scale=vector(groups)
        if kind=='q4-128':
            raw=torch.from_numpy(np.fromfile(stream,'u1',groups*64)).to(device)
            q=torch.stack((raw&15,raw>>4),1).view(groups,128).float()-8.
        elif kind=='trit-128':
            raw=torch.from_numpy(np.fromfile(stream,'u1',groups*26)).to(device)
            lookup=torch.tensor([[(byte//(3**i))%3-1 for i in range(5)] for byte in range(256)],dtype=torch.int8,device=device)
            q=lookup[raw.long()].reshape(groups,130)[:,:128]
        else:raise ValueError(kind)
        return (q*scale[:,None]).view(n,d)
    yield mat(V,embedding=True)
    for _ in range(N):
        yield vector();yield mat(3*D);yield mat(D);yield vector();yield mat(M);yield mat(D,M)
    yield vector();yield mat(V)
    if stream.read(1):raise ValueError('Trailing data')

class Large(Packed):
    def __init__(self,device,model,sha256):
        model=Path(model)
        spec=json.loads(model.with_name('writer.json').read_text())
        kind=spec['format']
        if digest(model)!=sha256 or sha256!=spec['sha256'] or model.stat().st_size!=BYTES[kind]:raise ValueError('Bad scale export')
        self.sha256,self.device=sha256,device
        tok=LAB.parent/'recall-chat/tokenizer.json'
        assert digest(tok)==spec['recipe']['tokenizer']
        self.tok=Tokenizer.from_file(str(tok));self.tok.encode_special_tokens=True
        with model.open('rb') as f:
            it=load(f,kind,device)
            self.emb=next(it)
            self.layers=[tuple(next(it) for _ in range(6)) for _ in range(N)]
            self.final,self.read=next(it),next(it)
            assert next(it,None) is None
        a=torch.arange(256)[:,None]*(1000**(-torch.arange(0,64,2)/64))
        self.co,self.si=a.cos().to(device),a.sin().to(device)
    def push(self,x,left,cache,offset=0):
        def norm(h,w):return h*w*torch.rsqrt(h.square().mean(-1,keepdim=True)+1e-5)
        batch,n=x.shape;t=offset+n
        pos=torch.arange(t,device=x.device)
        at=(pos[None,offset:]-left[:,None]).clamp(min=0)
        c,s=self.co[at][:,None],self.si[at][:,None]
        def rotate(y):
            u,v=y[...,::2],y[...,1::2]
            return torch.stack((u*c-v*s,u*s+v*c),-1).flatten(-2)
        mask=(pos[None,None,None,:]>=left[:,None,None,None]) & (pos[None,None,None,:]<=pos[None,None,offset:,None])
        h=self.emb[x]
        for i,(a,w,m,b,e,r) in enumerate(self.layers):
            q,k,v=F.linear(norm(h,a),w).view(batch,n,3,H,64).permute(2,0,3,1,4)
            k=rotate(k)
            if cache is not None:
                if not offset:cache.append(torch.empty(2,batch,H,256,64,device=x.device))
                store=cache[i];store[0,:,:,offset:t]=k;store[1,:,:,offset:t]=v
                k,v=store[0,:,:,:t],store[1,:,:,:t]
            att=F.scaled_dot_product_attention(rotate(q),k,v,attn_mask=mask)
            h=h+F.linear(att.transpose(1,2).reshape(batch,n,D),m)
            h=h+F.linear(F.relu(F.linear(norm(h,b),e)),r)
        return norm(h,self.final)
