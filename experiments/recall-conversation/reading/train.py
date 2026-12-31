"""Fit a bidirectional field classifier and token role tagger on synthetic data."""
import argparse
import json
import math
from pathlib import Path
import random
import torch
from torch import nn
from torch.nn import functional as F
from corpus import examples,LABELS,export_values

D,H,L,T=40,4,3,16
BATCH,STEPS,SEED=160,2000,5831
OUT=Path(__file__).resolve().parent


class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.a=nn.LayerNorm(D)
        self.qkv=nn.Linear(D,3*D)
        self.mix=nn.Linear(D,D)
        self.b=nn.LayerNorm(D)
        self.ff=nn.Linear(D,2*D)
        self.out=nn.Linear(2*D,D)

    def forward(self,x):
        n=x.shape[0]
        q,k,v=self.qkv(self.a(x)).view(n,T,3,H,D//H).permute(2,0,3,1,4)
        a=F.scaled_dot_product_attention(q,k,v)
        x=x+self.mix(a.transpose(1,2).reshape(n,T,D))
        return x+self.out(F.relu(self.ff(self.b(x))))


class Reader(nn.Module):
    def __init__(self,vocab):
        super().__init__()
        self.embedding=nn.Embedding(len(vocab),D)
        nn.init.normal_(self.embedding.weight,std=.17)
        self.pos=nn.Parameter(torch.randn(T,D)*.09)
        self.blocks=nn.Sequential(*(Block() for _ in range(L)))
        self.norm=nn.LayerNorm(D)
        self.field=nn.Linear(D,len(LABELS))
        self.role=nn.Linear(D,3)

    def forward(self,ids):
        z=self.norm(self.blocks(self.embedding(ids)+self.pos))
        return self.field(z[:,0]),self.role(z[:,1:])


def train(device):
    torch.manual_seed(SEED)
    torch.set_num_threads(2)
    rows=examples(SEED)
    vocab=['<pad>','<cls>']+sorted({w for sentence in rows for w in sentence})
    ids={w:i for i,w in enumerate(vocab)}
    x=torch.zeros((len(rows),T),dtype=torch.long)
    x[:,0]=1
    label=torch.zeros(len(rows),dtype=torch.long)
    role=torch.full((len(rows),T-1),-100,dtype=torch.long)
    for i,(sentence,(k,tags)) in enumerate(rows.items()):
        x[i,1:len(tags)+1]=torch.tensor([ids[t] for t in sentence])
        label[i]=k
        role[i,:len(tags)]=torch.tensor(tags)
    x,label,role=x.to(device),label.to(device),role.to(device)
    model=Reader(vocab).to(device)
    params=sum(p.numel() for p in model.parameters())
    opt=torch.optim.AdamW(model.parameters(),lr=.002,weight_decay=.02,fused=device=='cuda')
    print(device,len(rows),'rows,',len(vocab),'words,',params,'parameters',flush=True)
    for step in range(1,STEPS+1):
        batch=torch.randint(len(rows),(BATCH,),device=device)
        opt.param_groups[0]['lr']=.002*min(step/80,1)*(.55+.45*math.cos(math.pi*step/STEPS))
        logits,tags=model(x[batch])
        loss=F.cross_entropy(logits,label[batch])+1.5*F.cross_entropy(tags.flatten(0,1),role[batch].flatten())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1.)
        opt.step()
        if step%400==0: print(step,float(loss.detach()),flush=True)
    model=model.cpu().eval()
    with torch.no_grad():
        results=[model(inputs) for inputs in x.cpu().split(256)]
        field,slots=[torch.cat(group).softmax(-1) for group in zip(*results)]
        exact=((field.argmax(-1)==label.cpu()) & ((slots.argmax(-1)==role.cpu())|(role.cpu()==-100)).all(1))
        print('Training exact:',int(exact.sum()),flush=True)
        data=[]
        sentences=list(rows)
        for i in random.Random(4137).sample(range(len(rows)),64):
            sentence=sentences[i]
            data.append([sentence,int(field[i].argmax()),slots[i,:len(sentence)].argmax(-1).tolist(),
                         float(field[i].max()),slots[i,:len(sentence)].max(-1).values.tolist()])
    cfg=dict(params=params,seed=SEED,steps=STEPS,rows=len(rows),fit=int(exact.sum()),width=D,
             heads=H,depth=L,length=T,vocab=vocab,fields=LABELS)
    (OUT/'reference.json').write_text(json.dumps(data,indent=1)+'\n')
    with (OUT/'weights.mjs').open('w',encoding='utf8',newline='\n') as f:
        f.write('// Exported with train.py, row-major weights.\n')
        f.write('export const config='+json.dumps(cfg)+';\nexport const weights={\n')
        for name,p in model.state_dict().items():
            f.write('  '+json.dumps(name)+':['+','.join(f'{x:.7g}' for x in p.flatten().tolist())+'],\n')
        f.write('};\n')


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--cpu',action='store_true')
    opts=args.parse_args()
    train('cuda' if torch.cuda.is_available() and not opts.cpu else 'cpu')
    export_values()
