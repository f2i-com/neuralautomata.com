"""Packed Recall 6 study backend. Pure FP32, independent per-row positions and caches."""
import argparse, hashlib, json, time, os
from pathlib import Path
import numpy as np
import torch
import torch.nn.functional as F
from tokenizers import Tokenizer

BASE=Path(__file__).resolve().parent.parent/'recall-chat'
MODEL=BASE/'recall.bin'
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

class Packed:
    def __init__(self,device):
        source=json.loads((BASE/'../../public/data/recall-chat.json').read_text(encoding='utf8'))
        if digest(MODEL)!=source['quantized']['packed'] or digest(MODEL)!='5fb0e1eb2b8bdd6d4a503fdc8ca72d39365792e17a65ce2db2a556afa475c691':
            raise ValueError('Writer digest mismatch')
        if digest(BASE/'tokenizer.json')!='82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089':
            raise ValueError('Tokenizer mismatch')
        self.tok=Tokenizer.from_file(str(BASE/'tokenizer.json'))
        self.tok.encode_special_tokens=True
        self.device=device
        with MODEL.open('rb') as f:
            def v(n=640):
                return torch.from_numpy(np.fromfile(f,'<f4',n)).to(device)
            def mat(n,d=640):
                scale=v(n)
                return torch.from_numpy(np.fromfile(f,'i1',n*d)).view(n,d).to(device).float()*scale[:,None]
            self.emb=mat(4096)
            self.layers=[(v(),mat(1920),mat(640),v(),mat(1880),mat(640,1880)) for i in range(11)]
            self.final,self.read=v(),mat(4096)
            assert not f.read(1)
        a=torch.arange(256)[:,None]*(1000**(-torch.arange(0,64,2)/64))
        self.co,self.si=a.cos().to(device),a.sin().to(device)

    def push(self,x,left,cache,offset=0):
        def norm(h,s):
            return h*s*torch.rsqrt(h.square().mean(-1,keepdim=True)+1e-5)
        batch,n=x.shape
        t=n+offset
        pos=torch.arange(t,device=x.device)
        at=(pos[None,offset:]-left[:,None]).clamp(min=0)
        c,s=self.co[at][:,None],self.si[at][:,None]
        def rotate(y):
            u,v=y[...,::2],y[...,1::2]
            return torch.stack((u*c-v*s,u*s+v*c),-1).flatten(-2)
        mask=(pos[None,None,None,:]>=left[:,None,None,None]) & (pos[None,None,None,:]<=pos[None,None,offset:,None])
        h=self.emb[x]
        for i,(a,w,m,b,e,r) in enumerate(self.layers):
            q,k,v=F.linear(norm(h,a),w).view(batch,n,3,10,64).permute(2,0,3,1,4)
            k=rotate(k)
            if cache is not None:
                if not offset:
                    cache.append(torch.empty(2,batch,10,256,64,device=x.device))
                store=cache[i]
                store[0,:,:,offset:t]=k
                store[1,:,:,offset:t]=v
                k,v=store[0,:,:,:t],store[1,:,:,:t]
            att=F.scaled_dot_product_attention(rotate(q),k,v,attn_mask=mask)
            h=h+F.linear(att.transpose(1,2).reshape(batch,n,640),m)
            h=h+F.linear(F.relu(F.linear(norm(h,b),e)),r)
        return norm(h,self.final)

    def tensor(self,rows):
        n=max(map(len,rows))
        left=[n-len(row) for row in rows]
        return (torch.tensor([[0]*k+r for r,k in zip(rows,left)],device=self.device),
                torch.tensor(left,device=self.device))

    def rank(self,rows):
        # Teacher-forced candidates use fresh rows, with no autoregressive cache.
        inputs,targets,owners=[],[],[]
        out=[[] for _ in rows]
        for i,r in enumerate(rows):
            for candidate in r.get('candidates',[]):
                ids=self.tok.encode(candidate).ids+[3]
                if len(ids)>96:raise ValueError('Candidate over 96')
                inputs.append(r['ids']+ids[:-1])
                targets.append(ids)
                owners.append(i)
        for start in range(0,len(inputs),64):
            x,left=self.tensor(inputs[start:start+64])
            h=self.push(x,left,None)
            lengths=[len(c) for c in targets[start:start+64]]
            ys=[y for c in targets[start:start+64] for y in c]
            ii=[i for i,n in enumerate(lengths) for _ in range(n)]
            jj=[j for n in lengths for j in range(-n,0)]
            z=F.linear(h[ii,jj],self.read)
            loss=F.cross_entropy(z,torch.tensor(ys,device=self.device),reduction='none').cpu().numpy()
            at=0
            for j,n in enumerate(lengths):
                out[owners[start+j]].append(float(loss[at:at+n].mean(dtype=np.float64)))
                at+=n
        return out

    def generate(self,rows):
        x,left=self.tensor([r['ids'] for r in rows])
        size=x.shape[1]
        if any(not 0<len(r['ids'])<=160 or any(not 0<=t<4096 for t in r['ids']) for r in rows):
            raise ValueError('Invalid writer input')
        cache=[]
        logits=F.linear(self.push(x,left,cache)[:,-1],self.read)
        first=logits.clone()
        done=[False]*len(rows)
        tokens=[[] for _ in rows]
        rands=[(int(r.get('seed',0))*2654435761)&0xffffffff for r in rows]
        for step in range(96):
            logits[:,[0,1,2,4]]=-torch.inf
            ids=logits.argmax(1)
            if any(rands):
                probs,order=(logits.double()/.88).softmax(-1).sort(descending=True,stable=True)
                cum=probs.cumsum(-1)
                for i,x0 in enumerate(rands):
                    if x0:
                        x0^=x0<<13&0xffffffff
                        x0^=x0>>17
                        x0^=x0<<5&0xffffffff
                        rands[i]=x0
                u=torch.tensor([(x0+.5)/4294967296 for x0 in rands],device=self.device,dtype=torch.float64)
                threshold=u*cum.gather(1,(cum<.92).sum(1,keepdim=True)).flatten()
                draw=order.gather(1,(cum<threshold[:,None]).sum(1,keepdim=True)).flatten()
                ids=torch.where(torch.tensor(rands,device=self.device)>0,draw,ids)
            for i,val in enumerate(ids.tolist()):
                if not done[i]:
                    tokens[i].append(val)
                    done[i]=val==3
            if all(done) or step==95:break
            logits=F.linear(self.push(ids[:,None],left,cache,size+step)[:,0],self.read)
        return tokens,first

    def run(self,rows):
        start=time.perf_counter()
        tokens,_=self.generate(rows)
        elapsed=(time.perf_counter()-start)*1000
        costs=self.rank(rows)
        for row,seq,nll in zip(rows,tokens,costs):
            text=self.tok.decode(seq)
            yield dict(id=row['id'],text=text,tokens=seq,status='ok' if text.strip() else 'empty',
                       nll=nll,ms=elapsed/len(rows),batchMs=elapsed)

@torch.inference_mode()
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--device',default='cpu')
    ap.add_argument('--batch',type=int,default=64)
    ap.add_argument('--input',type=Path)
    ap.add_argument('--output',type=Path)
    ap.add_argument('--check',action='store_true')
    args=ap.parse_args()
    torch.set_num_threads(4)
    torch.backends.cuda.matmul.allow_tf32=False
    model=Packed(args.device)
    if args.check:
        ref=json.loads((BASE/'reference.json').read_text())
        rows=[{'ids':r['ids'][:]} for r in ref]
        maximum=0.
        for j in range(4):
            x,left=model.tensor([r['ids'] for r in rows])
            y=F.linear(model.push(x,left,None)[:,-1],model.read)
            z=torch.tensor([r['logits'][j] for r in ref],device=args.device)
            assert torch.equal(y.argmax(-1),z.argmax(-1))
            maximum=max(maximum,float((y-z).abs().max()))
            for r,idx in zip(rows,z.argmax(-1).tolist()):r['ids'].append(idx)
        assert maximum<=.0001
        print('Packed parity 16/16, 65,536 scores, max error',maximum)
        return
    rows=[json.loads(line) for line in args.input.read_text(encoding='utf-8-sig').splitlines() if line]
    if len({r['id'] for r in rows})!=len(rows):raise ValueError('Nonunique ids')
    args.output.parent.mkdir(parents=True,exist_ok=True)
    # Resume only a complete batch prefix of byte-identical inputs and code.
    meta=args.output.with_suffix(args.output.suffix+'.manifest.json')
    spec=dict(inputs=digest(args.input),code=digest(Path(__file__)),model=digest(MODEL),
              torch=str(torch.__version__),device=args.device,batch=args.batch)
    offset=0
    if args.output.exists() and meta.exists() and json.loads(meta.read_text())==spec:
        with args.output.open('rb+') as f:
            good=0
            for i,line in enumerate(f):
                if not line.endswith(b'\n'):break
                if json.loads(line)['id']!=rows[i]['id']:raise ValueError('Corrupt resume')
                if (i+1)%args.batch==0 or i+1==len(rows):
                    offset=i+1
                    good=f.tell()
            f.truncate(good)
    with args.output.open('a' if offset else 'w',encoding='utf8',newline='\n') as f:
        meta.write_text(json.dumps(spec,indent=2))
        for i in range(offset,len(rows),args.batch):
            for r in model.run(rows[i:i+args.batch]):f.write(json.dumps(r)+'\n')
            f.flush()
            if i%(args.batch*20)==0:print(i+args.batch,'of',len(rows),flush=True)

if __name__=='__main__':main()
