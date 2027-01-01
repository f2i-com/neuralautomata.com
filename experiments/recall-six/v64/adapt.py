"""Matched reply-token training with restartable, paired fictional data."""
import argparse, hashlib, json, math, random, sys, time
from pathlib import Path
from collections import defaultdict
from functools import lru_cache
import numpy as np
import torch
from torch.nn import functional as F
from tokenizers import Tokenizer

HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'v63'
sys.path[1:1]=[str(OLD),str(HERE.parent/'v62'),str(HERE.parent/'v61')]
from train import Writer, collate, save, digest, RELEASE, TOKEN
from export import ORDER, convert
from eval.backend import Packed
from lessons64 import pairs

PARENT='867be574415e5e6892d1b63d5fe9b1817b31f0b018d5f5bf2d85bc5d6f7176a2'
SEED=641733
GROUPS=('old','entity','intent','story')
# Units of 560 rows. Same total of 4,800 supervised tokens and five updates
# per unit in either arm. Pair counts differ to allow for long social replies.
PLAN={'mixed':[(95,1920),(49,960),(42,960),(94,960)],
      'new':[(0,0),(80,1600),(70,1600),(130,1600)]}
def sha(ids):
    return hashlib.sha256(np.asarray(ids,dtype='<u2').tobytes()).digest()

@lru_cache(maxsize=1)
def tokenizer():
    assert digest(RELEASE/'tokenizer.json')==TOKEN
    t=Tokenizer.from_file(str(RELEASE/'tokenizer.json'))
    t.encode_special_tokens=True
    return t

@lru_cache(maxsize=80000)
def enc(text):
    return tokenizer().encode(text).ids

def encode(row):
    hist,q,a=row
    x,y=[1,*enc(q),2],[*enc(a),3]
    if len(x)>160 or len(y)>96 or min(y[:-1])<5:return
    for ask,reply in hist[-12:][::-1]:
        prev=[1,*enc(ask),2,*enc(reply),3]
        if len(x)+len(prev)>160:break
        x=prev+x
    return x,y

def development(smoke=False,seed=SEED):
    for i,g in enumerate(GROUPS):
        examples=pairs(g,random.Random(seed+1009*(i+1)),True)
        need=12 if smoke else (800 if not i else 300)
        for _ in range(need):
            for row in next(examples):
                item=encode(row)
                if item:yield g,item,row

def examples(arm,smoke=False,seed=SEED):
    dev=[item for g,item,row in development(smoke,seed)]
    exclude={sha(x) for x,y in dev}
    units=1 if smoke else 224
    train=[];counts={};skipped=0
    for i,(g,(rows,tokens)) in enumerate(zip(GROUPS,PLAN[arm])):
        if not rows:continue
        num,target=units*rows,units*tokens
        rng=random.Random(seed+i*4711)
        stream=pairs(g,rng,False)
        sizes=defaultdict(list)
        def fill(n):
            nonlocal skipped
            for _ in range(n):
                duo=[encode(x) for x in next(stream)]
                if any(not z or sha(z[0]) in exclude for z in duo):
                    skipped+=1
                    continue
                sizes[sum(len(y) for _,y in duo)].append(duo)
        # Keep a reservoir of intact pairs. Near the end solve the remaining
        # token allocation exactly with two pairs, without clipping any target.
        fill(300 if smoke else 1000)
        initial=len(train)
        left=target
        for count in range(num,2,-1):
            if sum(map(len,sizes.values()))<150:fill(500)
            if count==24:fill(400)
            average=left/count
            candidates=[s for s in sizes if sizes[s]]
            error=left-count*target/num
            if abs(error)>15 or count<18:
                goal=target/num+min(5,max(-5,error))
                n=min(candidates,key=lambda k:abs(k-goal))
                if abs(error)>16 and ((error>0 and n<=target/num) or (error<0 and n>=target/num)):
                    fill(84)
                    n=min((k for k in sizes if sizes[k]),key=lambda k:abs(k-goal))
            else:
                n=rng.choices(candidates,weights=[len(sizes[s]) for s in candidates])[0]
            train.extend(sizes[n].pop())
            left-=n
        for _ in range(25):
            options=[n for n in list(sizes) if sizes[n] and len(sizes.get(left-n,()))>int(n==left-n)]
            if options:break
            fill(100)
        if not options:raise RuntimeError((g,left,'cannot allocate last two pairs'))
        n=rng.choice(options)
        train.extend(sizes[n].pop());train.extend(sizes[left-n].pop())
        assert len(train)-initial==num*2
        assert sum(len(y) for x,y in train[initial:])==target
        counts[g]={'pairs':num,'replyTokens':target}
    def stats(rows):
        h=hashlib.sha256()
        for x,y in rows:h.update(sha(x+y))
        return dict(rows=len(rows),replyTokens=sum(len(y) for x,y in rows),sha256=h.hexdigest())
    return train,dev,dict(train=dict(stats(train),groups=counts,skipped=skipped),dev=stats(dev))

def packed(folder,device):
    rec=json.loads((folder/'writer.json').read_text(encoding='utf8'))
    m=Packed(device,folder/'recall.bin',rec['sha256'])
    return dict(zip(ORDER,[m.emb,*[t for layer in m.layers for t in layer],m.final,m.read],strict=True))

def batches(rows,epoch,seed,size=112):
    r=random.Random(seed+epoch)
    ids=list(range(len(rows)));r.shuffle(ids)
    ids.sort(key=lambda i:sum(map(len,rows[i]))//8)
    blocks=[ids[i:i+size] for i in range(0,len(ids),size)]
    r.shuffle(blocks)
    return blocks

def run(args):
    root=args.out
    root.mkdir(exist_ok=True,parents=True)
    if (root/'writer.json').exists():
        if not args.resume:raise FileExistsError('Completed arm, choose a new directory')
        record=json.loads((root/'writer.json').read_text())
        assert digest(root/'recall.bin')==record['sha256']
        assert (record['recipe']['seed'],record['recipe']['arm'],record['recipe']['smoke'])==(args.seed,args.arm,args.smoke)
        return
    if (root/'last.pt').exists() and not args.resume:raise FileExistsError('Specify --resume')
    device=torch.device(args.device)
    cuda=device.type=='cuda'
    torch.manual_seed(args.seed);torch.set_num_threads(6)
    if cuda:torch.cuda.set_device(device)
    assert digest(OLD/'recall.bin')==PARENT
    net=Writer()
    net.load_state_dict(packed(OLD,'cpu'))
    net=net.to(device)
    train,dev,data=examples(args.arm,args.smoke,args.seed)
    print('data',data,flush=True)
    steps=len(train)//112
    epochs=1 if args.smoke else 2
    peak=.000026
    recipe=dict(base=PARENT,tokenizer=TOKEN,smoke=args.smoke,arm=args.arm,seed=args.seed,device=str(device),
        hardware=torch.cuda.get_device_name(device) if cuda else 'CPU',precision='bf16' if cuda else 'float32',
        batch=112,epochs=epochs,rate=peak,python=sys.version.split()[0],torch=str(torch.__version__),data=data,
        source={p:digest(HERE/p) for p in ('adapt.py','lessons64.py','../v63/lessons63.py','../v62/dialogues.py','../v61/train.py','../v61/lessons.py','../v61/eval/backend.py','../../recall-chat/export.py')})
    (root/'data.json').write_text(json.dumps(recipe,indent=2)+'\n')
    def loss(rows,block):
        x,b,t,y=[torch.from_numpy(v).to(device,non_blocking=True) for v in collate([rows[i] for i in block])]
        with torch.autocast(device.type,dtype=torch.bfloat16,enabled=cuda):
            return F.cross_entropy(net(x,b,t),y),len(y)
    @torch.no_grad()
    def validate():
        net.eval()
        total=cnt=0
        for block in batches(dev,0,args.seed):
            v,n=loss(dev,block)
            total+=v.item()*n;cnt+=n
        return total/cnt
    opt=torch.optim.AdamW(net.parameters(),lr=peak,betas=(.9,.95),weight_decay=.04,fused=cuda)
    pos=0;curve=[];best=math.inf;total=cnt=0
    def batch_key(pos):
        if pos==steps*epochs:return 'end'
        indices=batches(train,pos//steps,args.seed)[pos%steps]
        return hashlib.sha256(b''.join(sha(train[i][0]+train[i][1]) for i in indices)).hexdigest()
    if (root/'last.pt').exists():
        cp=torch.load(root/'last.pt',map_location='cpu',weights_only=True)
        assert cp['recipe']==recipe
        net.load_state_dict(cp['model']);opt.load_state_dict(cp['optim'])
        curve=cp['curve'];best=cp['best'];pos=cp['pos'];baseline=cp['baseline']
        total,cnt=cp['loss']
        assert batch_key(pos)==cp['next']
        print('Restart reproduced next batch',pos,cp['next'],flush=True)
        torch.set_rng_state(cp['rng'])
        if cuda:torch.cuda.set_rng_state(cp['gpu'],device)
        del cp
    else:
        baseline=validate()
    start=time.monotonic()
    for epoch in range(pos//steps,epochs):
        net.train()
        order=batches(train,epoch,args.seed)
        for j in range(pos%steps,steps):
            f=(pos+1)/(steps*epochs)
            opt.param_groups[0]['lr']=peak*min(1,f/.05)*(.13+.435*(1+math.cos(f*math.pi)))
            opt.zero_grad(set_to_none=True)
            v,n=loss(train,order[j]);v.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
            opt.step()
            total+=v.item()*n;cnt+=n;pos+=1
            if pos%200==0:print(args.arm,pos,steps*epochs,total/cnt,round(time.monotonic()-start,1),flush=True)
            if j+1==steps:
                assert cnt==data['train']['replyTokens']
                score=validate()
                rec=dict(epoch=epoch+1,updates=pos,trainNLL=total/cnt,devNLL=score)
                print(rec,flush=True)
                assert math.isfinite(score)
                curve.append(rec);total=cnt=0
                if score<best:
                    best=score
                    save(dict(model=net.state_dict(),metrics=rec,recipe=recipe),root/'best.pt')
            if j+1==steps or pos%560==0 or pos==args.pause:
                save(dict(model=net.state_dict(),optim=opt.state_dict(),recipe=recipe,pos=pos,curve=curve,
                          best=best,baseline=baseline,loss=[total,cnt],rng=torch.get_rng_state(),
                          gpu=torch.cuda.get_rng_state(device) if cuda else None,next=batch_key(pos)),root/'last.pt')
            if pos==args.pause:return
    cp=torch.load(root/'best.pt',map_location='cpu',weights_only=True)
    assert cp['recipe']==recipe
    convert(cp['model'],root/'recall.bin')
    record=dict(recipe=recipe,baselineDevNLL=baseline,curve=curve,chosen=cp['metrics'],parameters=49750400,sha256=digest(root/'recall.bin'))
    (root/'writer.json').write_text(json.dumps(record,indent=2)+'\n',encoding='utf8',newline='\n')
    print('Exported',record['sha256'],flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--arm',choices=['mixed','new'],required=True)
    p.add_argument('--seed',type=int,default=SEED)
    p.add_argument('--device',default='cpu')
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--smoke',action='store_true')
    p.add_argument('--resume',action='store_true')
    p.add_argument('--pause',type=int,default=-1,help='Save and stop after this update for resume testing')
    run(p.parse_args())
