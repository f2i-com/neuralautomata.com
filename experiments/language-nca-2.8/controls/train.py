"""Train proposals independently of the protected, deterministic decision."""
import time, math, statistics, json, hashlib, sys
from pathlib import Path
import torch
from torch import nn
import numpy as np
P=Path(__file__).resolve().parent
torch.set_num_threads(2)
torch.use_deterministic_algorithms(True)
OPS=['lt','gt','le','ge','eq']
D=11
H=16
class Proposal(nn.Module):
    def __init__(self,kind):
        super().__init__()
        self.kind=kind
        self.encoder=nn.Linear(D,H)
        self.head=nn.Linear(H,1)
        if kind=='gru':self.unit=nn.GRUCell(H,H)
        else:
            # 2x2 with non-wrapping von Neumann neighbourhoods. All cells get
            # the same input plus a fixed location tag. Same parameters and ticks.
            self.unit=nn.Sequential(nn.Linear(H*3+2,H),nn.Tanh(),nn.Linear(H,H*2))
            self.register_buffer('pos',torch.tensor([[-1.,-1.],[-1,1],[1,-1],[1,1]]))
            self.register_buffer('mix',torch.tensor([[0.,.5,.5,0],[.5,0,0,.5],[.5,0,0,.5],[0,.5,.5,0]]) if kind=='grid' else torch.eye(4))
    def forward(self,x):
        z=self.encoder(x).tanh()
        n=len(z)
        h=z.new_zeros(n,H) if self.kind=='gru' else z.new_zeros(n,4,H)
        for i,u in enumerate(z.unbind(1)):
            mask=x[:,i,0:1]
            if self.kind=='gru':
                h=torch.where(mask.bool(),self.unit(u,h),h)
                continue
            v=u[:,None].expand(-1,4,-1)
            for t in range(2):
                nb=torch.matmul(self.mix,h)
                a,g=self.unit(torch.cat([h,nb,v,self.pos.expand(n,-1,-1)],2)).chunk(2,-1)
                h=h+mask[:,:,None]*g.sigmoid()*(a.tanh()-h)
        return self.head(h if self.kind=='gru' else h[:,-1]).squeeze(-1)

def samples(n,rng):
    # Programmatically generated comparison tuples. No text, family or response IDs.
    scale=rng.choice([9,12,24,50,60,100],n)
    a=rng.integers(1,scale)
    b=np.clip(a+rng.choice([-4,-3,-2,-1,0,1,2,3,4],n),0,scale)
    op=rng.integers(0,5,n)
    eligible=rng.random(n)>.12
    can=rng.random(n)>.17
    y=np.choose(op,[b<a,b>a,b<=a,b>=a,b==a])&can&eligible
    x=np.zeros((n,6,D),np.float32)
    x[:,0,0:2]=1;x[:,0,2]=a/scale;x[np.arange(n),0,3+op]=1
    delays=rng.integers(0,4,n)
    for j in range(3):x[:,1+j,0]=j<delays
    x[:,4]=x[:,0]*(rng.random((n,1))<.5)
    x[:,5,0]=1;x[:,5,8]=b/scale;x[:,5,9]=eligible;x[:,5,10]=can
    return torch.from_numpy(x),torch.tensor(y,dtype=torch.float32)

def features(f,delay,recent):
    r=f.get('base') or {};o=f.get('obs') or {};v=o.get('value') or {}
    scale=r.get('d') or {'appointment':1440,'temperature':50,'inventory':100,'project':1}.get(f.get('metric'),100)
    x=np.zeros((delay+3,D),np.float32)
    if f.get('op') in OPS:
        x[0,0:2]=1;x[0,2]=r['n']/scale;x[0,3+OPS.index(f['op'])]=1
    x[1:1+delay,0]=1
    if recent:x[-2]=x[0]
    x[-1,0]=1;x[-1,8]=v.get('n',0)/scale
    x[-1,9]=bool(o and r and o['metric']==f['metric'] and o['subject']==f['subject'] and r['unit']==v['unit'] and (not r.get('d') or not v.get('d') or r['d']==v['d']))
    x[-1,10]=f['allowed']
    return x

def encode(rows,recent):
    batch=[]
    for r in rows:
        v=features(r['features'],r['wait'] if recent else 18,recent)
        batch.append(np.pad(v,((6-len(v) if recent else 0,0),(0,0))))
    return torch.from_numpy(np.stack(batch))

def summarize(p,y,guard):
    diff=((p==y).astype(float)-(guard==y)).reshape(-1,4).mean(1)
    idx=np.random.default_rng(72).integers(0,len(diff),(2000,len(diff)))
    ci=np.quantile(diff[idx].mean(1),[.025,.975])
    return dict(correct=int((p==y).sum()),falseFires=int((p&~y).sum()),missed=int((~p&y).sum()),
        gains=int(((p==y)&(guard!=y)).sum()),losses=int(((p!=y)&(guard==y)).sum()),
        paired95=[round(float(k),4) for k in ci],predictions=''.join('1' if b else '0' for b in p))

def fit(seed,kind):
    torch.manual_seed(seed)
    rng=np.random.default_rng(seed)
    net=Proposal(kind)
    opt=torch.optim.AdamW(net.parameters(),lr=.009)
    for i in range(460):
        x,y=samples(192,rng)
        loss=nn.functional.binary_cross_entropy_with_logits(net(x),y)
        opt.zero_grad();loss.backward();opt.step()
    return net.eval()

def save(net,path):
    export={k:v.detach().tolist() for k,v in net.state_dict().items()}
    path.write_text(json.dumps(export,separators=(',',':'))+'\n',encoding='utf8',newline='\n')

def main():
    start=time.perf_counter()
    rows=json.loads((P/'cases.json').read_text())['controlled']
    y=np.array([r['expected'] for r in rows])
    results=[];speed={}
    for kind in ['gru','grid','local']:
        for seed in [11,23,47]:
            file=P/(kind+'-'+str(seed)+'.json')
            if '--verify' in sys.argv:
                net=Proposal(kind)
                net.load_state_dict({k:torch.tensor(v) for k,v in json.loads(file.read_text()).items()})
                net.eval()
            else:
                net=fit(seed,kind);save(net,file)
            for recent in [True,False]:
                x=encode(rows,recent)
                with torch.inference_mode():
                    proposal=(net(x)>0).numpy()
                    if '--verify' not in sys.argv:
                        times=[]
                        for sample in x[:50]:
                            t=time.perf_counter_ns();net(sample[None]);times.append((time.perf_counter_ns()-t)/1e6)
                        speed[file.name+str(recent)]=list(np.percentile(times,[50,95]))
                safe=np.array([r['free' if recent else 'long']['asked'] for r in rows])
                results.append(dict(kind=kind,seed=seed,parameters=sum(t.numel() for t in net.parameters()),recent=recent,
                    bytes=file.stat().st_size,sha256=hashlib.sha256(file.read_bytes()).hexdigest(),
                    raw=summarize(proposal,y,safe),guarded=summarize(proposal&safe,y,safe)))
            print(kind,seed,results[-2]['raw']['correct'],results[-1]['raw']['correct'],flush=True)
    content=json.dumps(results,indent=2)+'\n'
    if '--verify' in sys.argv:assert content==(P/'models.json').read_text()
    else:
        (P/'models.json').write_text(content,newline='\n')
        (P/'timing.json').write_text(json.dumps(dict(totalSeconds=time.perf_counter()-start,torch=torch.__version__,threads=2,latencyMs=speed),indent=2)+'\n',newline='\n')
if __name__=='__main__':main()
