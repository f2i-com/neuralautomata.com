"""Train only the new clause pointer. No chat transcripts are used."""
import argparse,json,time
import numpy as np
import torch
from torch import nn
from grammar import ID,VOC,ROOT,L,data

class Pointer(nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding=nn.Embedding(len(VOC),24,padding_idx=0)
        self.gru=nn.GRU(24,40,batch_first=True,bidirectional=True)
        self.q=nn.Linear(80,64)
        self.k=nn.Linear(80,64)
        self.skip=nn.Linear(80,2)
        self.rel=nn.Parameter(-.4*torch.arange(-16,17).abs().float().repeat(2,1))
        self.rkey=nn.Parameter(torch.randn(2,33,32)*.07)
        ix=torch.arange(L)
        self.register_buffer('dist',(ix[None,:]-ix[:,None]).clamp(-16,16)+16,persistent=False)

    def forward(self,x):
        h=self.gru(self.embedding(x))[0]
        def heads(layer):
            return layer(h).reshape(len(x),L,2,32).transpose(1,2)
        q=heads(self.q)
        positional=(q@self.rkey.transpose(-1,-2)).gather(3,self.dist.expand(len(x),2,-1,-1))
        y=(q@heads(self.k).transpose(-1,-2)+positional)/(32**.5)+self.rel[:,self.dist]
        y=y.masked_fill((x!=ID['n'])[:,None,None,:],-1e4)
        return torch.cat([y.transpose(1,2),self.skip(h).unsqueeze(-1)],-1)

def run(seeds,device,steps):
    torch.set_num_threads(3)
    torch.backends.cudnn.allow_tf32=False
    torch.backends.cuda.matmul.allow_tf32=False
    x,y,u,v=[torch.as_tensor(a,device=device) for a in (*data(18010,20000),*data(18011,2048))]
    (ROOT/'runs').mkdir(exist_ok=True)
    for seed in seeds:
        start=time.time()
        torch.manual_seed(seed)
        model=Pointer().to(device)
        opt=torch.optim.AdamW(model.parameters(),lr=.006)
        sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0006)
        for step in range(steps):
            j=torch.randint(len(x),(192,),device=device)
            out=model(x[j])
            loss=nn.functional.cross_entropy(out.reshape(-1,L+1),y[j].flatten())
            opt.zero_grad(set_to_none=True);loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(),1.)
            opt.step();sched.step()
        with torch.no_grad():
            pred=model(u).argmax(-1)
            miss=(pred!=v)&(v!=-100)
            stats=dict(seed=seed,steps=steps,loss=round(float(loss),7),correct_sequences=int((~miss.any(dim=(1,2))).sum()),
                       sequences=len(u),mistakes=int(miss.sum()),pointers=int((v!=-100).sum()))
            print(stats,'seconds',round(time.time()-start,2),flush=True)
            obj=dict(vocab=VOC,stats=stats,weights={k:z.detach().cpu().numpy().astype(float).round(7).tolist() for k,z in model.state_dict().items()})
            (ROOT/f'runs/pointer-{seed}.json').write_text(json.dumps(obj,separators=(',',':'))+'\n',encoding='utf8')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--seeds',nargs='+',type=int,default=list(range(6)))
    p.add_argument('--device',default='cuda:0' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--steps',type=int,default=520)
    args=p.parse_args()
    run(args.seeds,args.device,args.steps)
