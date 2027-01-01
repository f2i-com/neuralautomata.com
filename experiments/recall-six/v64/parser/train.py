"""Train a small local joint slot tagger and utterance classifier, then export for JS."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys
import time

import torch
from torch import nn
from torch.nn import functional as F

from data import LABELS, ROLES, example, fold, generate, shape, tokenize, utf16

HERE=Path(__file__).resolve().parent
VERSION='recall64-frame/1'
D,H=16,32
MAX=48

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def encode(text,vocab):
    return [[vocab.get(fold(w),1),*shape(w)] for w,_,_ in tokenize(text)][:MAX]

def tensors(rows,vocab,device):
    ids=[encode(row['text'],vocab) for row in rows]
    tags=[[ROLES.index(y) for y in row['labels']] for row in rows]
    length=max(map(len,ids))
    assert length<=MAX and min(map(len,ids))>0
    pad=lambda row,v:row+[v]*(length-len(row))
    labels=[[LABELS[k].index(row['frame'][k]) for k in LABELS] for row in rows]
    return [torch.tensor(a,dtype=torch.long,device=device) for a in (
        [pad(x,[0,0,0]) for x in ids],[pad(x,-100) for x in tags],labels)]


class Parser(nn.Module):
    def __init__(self,vocab):
        super().__init__()
        self.words=nn.Embedding(len(vocab)+2,D,padding_idx=0)
        self.suffix=nn.Embedding(64,5)
        self.shape=nn.Embedding(8,3)
        self.layers=nn.ModuleList([nn.Linear((D+8)*3,H),nn.Linear(H*3,H)])
        self.tags=nn.Linear(H,len(ROLES))
        self.heads=nn.ModuleList([nn.Linear(H,len(v)) for v in LABELS.values()])

    def forward(self,ids):
        pad=ids[:,:,0].eq(0)
        words=ids[:,:,0]
        if self.training:
            dropout=torch.rand_like(words,dtype=torch.float)<.055
            words=words.masked_fill(dropout&~pad,1)
        x=torch.cat([self.words(words),self.suffix(ids[:,:,1]),self.shape(ids[:,:,2])],dim=2)
        x=x.masked_fill(pad.unsqueeze(2),0.)
        for layer in self.layers:
            z=F.pad(x,(0,0,1,1))
            x=F.relu(layer(torch.cat([z[:,:-2],x,z[:,2:]],dim=2)))
            x=x.masked_fill(pad.unsqueeze(2),0.)
        pooled=x.amax(dim=1)
        return self.tags(x),[head(pooled) for head in self.heads]


def losses(net,batch):
    ids,slots,frame=batch
    tags,heads=net(ids)
    return torch.stack([F.cross_entropy(tags.flatten(0,1),slots.flatten(),ignore_index=-100)]+
                       [F.cross_entropy(h,frame[:,i]) for i,h in enumerate(heads)])


@torch.inference_mode()
def predict(net,data,rows):
    tags,heads=net(data[0])
    prob=tags.softmax(2)
    slot_scores=prob.amax(2).masked_fill(data[1].eq(-100),1.)
    head_scores=torch.stack([h.softmax(1).amax(1) for h in heads],1)
    conf=torch.minimum(slot_scores.amin(1),head_scores.amin(1))
    labels=torch.stack([h.argmax(1) for h in heads],1)
    ok=(tags.argmax(2).eq(data[1])|data[1].eq(-100)).all(1)&labels.eq(data[2]).all(1)
    return dict(conf=conf.tolist(),correct=ok.tolist(),rows=len(rows))


def calibrate(stats):
    # Exact reference frames only. Penalise false accepts more than missed cases.
    entries=[]
    for threshold in [.25,.35,.45,.55,.65,.75,.85,.9,.95]:
        accepted=[ok for p,ok in zip(stats['conf'],stats['correct']) if p>=threshold]
        correct=sum(accepted)
        score=(correct-3*(len(accepted)-correct))/stats['rows']
        entries.append(dict(threshold=threshold,accepted=len(accepted),correct=correct,utility=score))
    return max(entries,key=lambda item:(item['utility'],item['threshold']))['threshold'],entries


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--seed',type=int,default=6401)
    p.add_argument('--device',default='cpu')
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--resume',action='store_true')
    p.add_argument('--smoke',action='store_true')
    args=p.parse_args()
    root=args.out.resolve()
    if root==HERE:raise ValueError('Train in a separate output directory')
    root.mkdir(exist_ok=True,parents=True)
    ck=root/'last.pt'
    if (ck.exists() or (root/'reader.json').exists()) and not args.resume:
        raise ValueError('Use --resume or a fresh output directory')
    device=torch.device(args.device)
    torch.set_num_threads(3)
    torch.manual_seed(args.seed)
    torch.backends.cuda.matmul.allow_tf32=False
    if device.type=='cuda':torch.cuda.set_device(device)
    sizes=[1600,240,240] if args.smoke else [52000,3000,3000]
    metadata=dict(seed=args.seed,sizes=sizes,smoke=args.smoke,version=VERSION,precision='float32',
                  device=args.device,torch=str(torch.__version__),python=sys.version.split()[0],
                  source={f:digest(HERE/f) for f in ('data.py','train.py')},data={})
    start=time.monotonic()
    splits={}
    for split,count in zip(['train','dev','test'],sizes):
        rows=list(generate(split,count,args.seed))
        path=root/(split+'.jsonl')
        path.write_text(''.join(json.dumps(row,ensure_ascii=False)+'\n' for row in rows),encoding='utf8',newline='\n')
        metadata['data'][split]=digest(path)
        splits[split]=rows
    words=Counter(fold(w) for row in splits['train'] for w,_,_ in tokenize(row['text']))
    vocab={w:i+2 for i,w in enumerate(sorted(w for w,v in words.items() if v>=3))}
    net=Parser(vocab).to(device)
    opt=torch.optim.AdamW(net.parameters(),lr=.005,weight_decay=.005)
    steps=2 if args.smoke else 12
    batch_size=256
    curve=[]
    best_loss=float('inf')
    if args.resume and ck.exists():
        saved=torch.load(ck,map_location=device,weights_only=True)
        if saved['metadata']!=metadata:raise ValueError('Changed training inputs')
        curve=saved['curve']
        net.load_state_dict(saved['net'])
        opt.load_state_dict(saved['optimizer'])
        best_loss=saved['best']
        torch.set_rng_state(saved['cpu_rng'].cpu())
        if device.type=='cuda':torch.cuda.set_rng_state(saved['gpu_rng'].cpu(),device)
    train=tensors(splits['train'],vocab,device)
    dev=tensors(splits['dev'],vocab,device)
    keys=['span',*LABELS.keys()]
    for epoch in range(len(curve),steps):
        net.train()
        opt.param_groups[0]['lr']=.005 if epoch<8 else .0015
        order=torch.randperm(len(splits['train']),device=device)
        total=torch.zeros(len(keys),device=device)
        for idx in order.split(batch_size):
            opt.zero_grad(set_to_none=True)
            batch=[v[idx] for v in train]
            loss=losses(net,batch)
            objective=loss.sum()+2*loss[0]
            objective.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(),2.)
            opt.step()
            total+=loss.detach()*len(idx)
        net.eval()
        with torch.no_grad():validation=losses(net,dev)
        score=(validation.sum()+2*validation[0]).item()
        row=dict(epoch=epoch+1,train=dict(zip(keys,(total/len(order)).tolist())),
                 dev=dict(zip(keys,validation.tolist())),score=score)
        curve.append(row)
        print(epoch+1,round(score,4),'seconds',round(time.monotonic()-start,2),flush=True)
        if score<best_loss:
            best_loss=score
            torch.save(net.state_dict(),root/'best.pt')
        state=dict(net=net.state_dict(),optimizer=opt.state_dict(),metadata=metadata,curve=curve,best=best_loss,
                   cpu_rng=torch.get_rng_state(),gpu_rng=torch.cuda.get_rng_state(device) if device.type=='cuda' else None)
        torch.save(state,root/'last.tmp')
        (root/'last.tmp').replace(ck)
    net.load_state_dict(torch.load(root/'best.pt',map_location=device,weights_only=True))
    net.eval()
    stats=predict(net,dev,splits['dev'])
    threshold,grid=calibrate(stats)
    packed=dict(version=VERSION,vocab=vocab,roles=ROLES,labels=LABELS,width=H,maxTokens=MAX,threshold=threshold,
                parameters=sum(t.numel() for t in net.parameters()),weights={k:t.flatten().tolist() for k,t in net.state_dict().items()})
    export=root/'reader.json'
    export.write_text(json.dumps(packed,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
    # Evaluate a literal round trip of the FP32 weights on CPU.
    net.to('cpu')
    sample=splits['dev'][:32]+splits['test'][:32]
    sample.extend(example(s,'other') for s in ['🚲 Jo\u0301se lives in Łódź.', 'Any chance you remember where I live?',
        '🤔 Aoife’s home is Perth.', 'Don’t save it.', 'Will will move to Perth in May.', 'My name is Will.', 'On Tuesday, Will handed the camera to Bill.'])
    cases=[]
    with torch.inference_mode():
        for row in sample:
            text=row['text']
            ids=encode(text,vocab)
            tags,heads=net(torch.tensor([ids]))
            scores=[t.softmax(-1) for t in [tags,*heads]]
            conf=min(float(t.amax(-1).min()) for t in scores)
            cases.append(dict(text=text,ids=ids,scores=[t[0].tolist() for t in scores],accepted=conf>=threshold,
                              offsets=[[utf16(text,a),utf16(text,b)] for w,a,b in tokenize(text)]))
    reference=dict(version=VERSION,sha256=digest(export),threshold=threshold,metadata=metadata,
                   chosen=min(curve,key=lambda r:r['score'])['epoch'],curve=curve,grid=grid,cases=cases)
    (root/'reference.json').write_text(json.dumps(reference,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
    print('Selected',reference['chosen'],'parameters',packed['parameters'],'threshold',threshold,'sha256',reference['sha256'])

if __name__=='__main__':
    main()
