"""Train the offline recurrent fact reader with PyTorch on synthetic English."""
import argparse
import json
import random
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

ROOT=Path(__file__).resolve().parent
TEXT=json.loads((ROOT/'english.json').read_text())
RELS=TEXT['relations']
FORMS=TEXT['train']
HELD=TEXT['heldOut']
SLOTS=14
D,H,A=40,72,48
LIMIT=9
SEED=931751
MARKERS=['<pad>','<story>','<record>','<ask>','<answer>','<end>']
SUBJECTS=['@s'+str(i) for i in range(SLOTS)]
VALUES=['@v'+str(i) for i in range(SLOTS-1)]
LEX=set("I don't know .".split())
for k in FORMS:
    assert not set(FORMS[k])&set(HELD[k])
    for line in FORMS[k]:
        LEX.update(line.split())
VOCAB=MARKERS+SUBJECTS+VALUES+RELS+sorted(LEX-{'S','V','R'})
ID={t:i for i,t in enumerate(VOCAB)}
N=len(VOCAB)
def encode(s):
    return [ID[t] for t in s.split()]

def fmt(line,row):
    return line.replace('S',row[0]).replace('R',row[1]).replace('V',row[2])

def pack(story,question,record,wording):
    # One terminating position per statement, plus the final question.
    tokens=[]; ends=[]
    clauses=[('<story>',item) for item in story]
    if record: clauses.append(('<record>',record))
    clauses.append(('<ask>',(*question,'')))
    for (marker,row),line in zip(clauses,wording,strict=True):
        tokens.extend([marker,*fmt(line,row).split()])
        ends.append(len(tokens)-1)
    return tokens+['<answer>'],ends

def item(rng,held=False):
    n=rng.randint(1,6)
    # The first-mention table can start empty or contain existing entries.
    # Randomly relabel its slots in training to expose all slot IDs.
    permute=not held and rng.random()<.65
    names=rng.sample(SUBJECTS,SLOTS) if permute else SUBJECTS
    vals=rng.sample(VALUES,SLOTS-1) if permute else VALUES
    people=rng.randint(1,min(n,4))
    pool=[(s,r) for s in names[:people] for r in RELS]
    keys=rng.sample(pool,n)
    if not permute:
        seen={}
        keys=[(seen.setdefault(s,names[len(seen)]),r) for s,r in keys]
    story=[(s,r,vals[i]) for i,(s,r) in enumerate(keys)]
    present=rng.random()<.71
    if present:
        subject,relation,value=rng.choice(story)
    else:
        unknown=[(s,r) for s in names[:len(set(s for s,r in keys))+1] for r in RELS if (s,r) not in keys]
        subject,relation=rng.choice(unknown)
        value=None
    chance=rng.random()
    record=None
    if chance<.40:
        value=value or vals[n]
        record=(subject,relation,value)
    elif chance<.57:
        alternatives=[row for row in story if row[:2]!=(subject,relation)]
        if alternatives:record=rng.choice(alternatives)
    query=(subject,relation)
    count=n+int(bool(record))
    wording=[rng.choice(FORMS['statement']) for i in range(count)]+[rng.choice(FORMS['question'])]
    tokens,ends=pack(story,query,record,wording)
    output=[subject,"'s",relation,'is',value,'.','<end>'] if value else ['I',"don't",'know','.','<end>']
    # Auxiliary training supervision only. The reader at inference never
    # compares subject, relation or answer symbols to select the sentence.
    support=n if chance<.40 else keys.index(query) if present else len(ends)-1
    return tokens, ends, output, support

def dataset(rows):
    count=len(rows)
    m=max(len(line)+len(y)-1 for line,_,y,_ in rows)
    k=max(len(e) for _,e,_,_ in rows)
    x=np.zeros((count,m),dtype=np.int64)
    ends=np.full((count,k),-1,dtype=np.int64)
    y=np.full((count,7),-100,dtype=np.int64)
    for i,(line,e,answer,_) in enumerate(rows):
        ids=[ID[t] for t in line+answer[:-1]]
        x[i,:len(ids)]=ids
        ends[i,:len(e)]=e
        y[i,:len(answer)]=[ID[t] for t in answer]
    return [torch.from_numpy(a) for a in (x,ends,y,np.array([r[3] for r in rows],dtype=np.int64))]

class Recurrent(nn.Module):
    def __init__(self):
        super().__init__()
        self.emb=nn.Embedding(N,D)
        self.gru=nn.GRU(D,H,batch_first=True)
        # Full GRU state plus a sum of learned word embeddings for each
        # sentence. The latter gives a direct path for rare slot spellings.
        self.q=nn.Linear(H+D,A)
        self.k=nn.Linear(H+D,A)
        self.ctx=nn.Linear(2*(H+D),H)
        self.step=nn.Linear(H,H)
        self.out=nn.Linear(H,N)

    def prefix(self,x,ends):
        e=self.emb(x)
        h,last=self.gru(e)
        idx=torch.arange(x.shape[0],device=x.device)
        positions=ends.clamp_min(0)
        sums=e.cumsum(dim=1)[idx[:,None],positions]
        body=sums-F.pad(sums[:,:-1],(0,0,1,0))
        sentences=torch.cat((h[idx[:,None],positions],body),dim=2)
        query=sentences[idx,(ends>=0).sum(1)-1]
        scores=(self.q(query).unsqueeze(1)*self.k(sentences)).sum(2)/(A**.5)
        attention=scores.masked_fill(ends<0,-1e8).softmax(dim=1)
        context=(sentences*attention.unsqueeze(-1)).sum(1)
        return h,last,self.ctx(torch.cat((query,context),dim=1)),attention

    def forward(self,x,ends):
        h,_,ctx,attention=self.prefix(x,ends)
        idx=torch.arange(x.shape[0],device=x.device)
        start=ends.max(dim=1).values+1
        positions=start.unsqueeze(1)+torch.arange(7,device=x.device)
        h=h[idx[:,None],positions.clamp_max(x.shape[1]-1)]
        return self.out((self.step(h)+ctx.unsqueeze(1)).tanh()),attention

@torch.no_grad()
def teacher_check(model,data):
    x,e,y,_=data
    pred=model(x,e)[0].argmax(2)
    return float(((pred==y)|(y==-100)).all(1).float().mean())

def save(model,seed,steps,count):
    meta=dict(seed=seed,steps=steps,examples=count,parameters=sum(p.numel() for p in model.parameters()),
              dim=D,hidden=H,attention=A,limit=LIMIT,vocab=VOCAB,relations=RELS,forms=HELD)
    with (ROOT/'weights.mjs').open('w',encoding='utf8',newline='\n') as out:
        out.write('// Generated by train.py. Flat weights in row-major order.\n')
        out.write('export const config='+json.dumps(meta,separators=(',',':'))+';\n')
        out.write('export const weights={\n')
        for name,p in model.state_dict().items():
            out.write(json.dumps(name)+':['+','.join(f'{v:.9g}' for v in p.flatten().tolist())+'],\n')
        out.write('};\n')

def train(seed,steps,count,device):
    torch.set_num_threads(2)
    torch.manual_seed(seed)
    torch.backends.cudnn.deterministic=True
    torch.backends.cudnn.benchmark=False
    rng=random.Random(seed)
    start=time.time()
    rows=[item(rng) for _ in range(count)]
    dev=[item(rng,True) for _ in range(512)]
    batches=[p.to(device) for p in dataset(rows)]
    checking=[p.to(device) for p in dataset(dev)]
    m=Recurrent().to(device)
    print(N,sum(p.numel() for p in m.parameters()),[tuple(p.shape) for p in batches],flush=True)
    opt=torch.optim.AdamW(m.parameters(),lr=.004,weight_decay=.01)
    schedule=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00018)
    for step in range(steps):
        ids=torch.randint(count,(192,),device=device)
        x,e,y,support=[p.index_select(0,ids) for p in batches]
        opt.zero_grad(set_to_none=True)
        output,attention=m(x,e)
        loss=F.cross_entropy(output.reshape(-1,N),y.flatten())+.35*F.nll_loss((attention+1e-12).log(),support)
        loss.backward()
        nn.utils.clip_grad_norm_(m.parameters(),1)
        opt.step()
        schedule.step()
        if (step+1)%250==0 or step==0 or step+1==steps:
            print(step+1,'loss',float(loss.detach()),'teacher-forced dev',teacher_check(m,checking),'s',time.time()-start,flush=True)
    save(m.cpu().eval(),seed,steps,count)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--seed',type=int,default=SEED)
    parser.add_argument('--steps',type=int,default=3000)
    parser.add_argument('--count',type=int,default=50000)
    parser.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    args=parser.parse_args()
    train(args.seed,args.steps,args.count,args.device)
