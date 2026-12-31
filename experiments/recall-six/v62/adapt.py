"""Recall 6.2 adaptation from the public 6.1 packed writer, with synthetic data only."""
import argparse
from collections import Counter
from functools import lru_cache
import hashlib, json, math, os, random, sys, time
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from tokenizers import Tokenizer

HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'v61'
sys.path.insert(0,str(OLD))
from train import Writer, collate, RELEASE, TOKEN, save, digest
from export import ORDER, convert
from eval.backend import Packed
from dialogues import generate
SEED=622734
PARENT='cbdb9becb6e4e5f01f8fe75fa3d166d9e2e6d3981a7762775da68d282ac43ad0'

def examples(smoke=False):
    tok=Tokenizer.from_file(str(RELEASE/'tokenizer.json'))
    tok.encode_special_tokens=True
    @lru_cache(maxsize=110000)
    def enc(x):return tok.encode(x).ids
    def key(ids):return hashlib.sha256(np.asarray(ids,dtype='<u2').tobytes()).digest()
    def stream(split,exclude):
        stats=Counter()
        data=[];d=hashlib.sha256();reject=0;dropped=0
        for label,h,q,a in generate(split,smoke):
            x=[1,*enc(q),2];y=[*enc(a),3]
            if len(x)>160 or len(y)>96:reject+=1;continue
            for u,v in h[-12:][::-1]:
                prev=[1,*enc(u),2,*enc(v),3]
                if len(prev)+len(x)>160:
                    dropped+=1
                    break
                x=prev+x
            assert len(y)>1 and min(y[:-1])>=5
            if key(x) in exclude:reject+=1;continue
            stats[label]+=1
            data.append((x,y))
            d.update(key(x+y))
        return data,dict(rows=len(data),counts=dict(stats),sha256=d.hexdigest(),excluded=reject,
                         cropped=dropped,replyTokens=sum(len(y) for x,y in data))
    dev,ds=stream('dev',set())
    train,ts=stream('train',{key(x) for x,y in dev})
    return train,dev,dict(train=ts,dev=ds)

def initial():
    if digest(OLD/'recall.bin')!=PARENT or digest(RELEASE/'tokenizer.json')!=TOKEN:
        raise ValueError('Unexpected 6.1 writer or tokenizer')
    m=Packed('cpu')
    params=[m.emb,*[t for layer in m.layers for t in layer],m.final,m.read]
    net=Writer()
    net.load_state_dict(dict(zip(ORDER,params,strict=True)))
    assert sum(x.numel() for x in net.parameters())==49750400
    with torch.inference_mode():
        x,left=m.tensor([[1,3724,2]])
        a=F.linear(m.push(x,left,None)[:,-1],m.read)
        b=net.eval()(x,torch.tensor([0]),torch.tensor([2]))
        torch.testing.assert_close(a,b,atol=.0001,rtol=.0001)
    return net

def run(args):
    torch.manual_seed(SEED);torch.set_num_threads(5)
    root=args.out;root.mkdir(exist_ok=True,parents=True)
    device=torch.device(args.device);cuda=device.type=='cuda'
    if cuda:torch.cuda.set_device(device)
    net=initial().to(device)
    print('Loaded verified packed parent',PARENT,flush=True)
    train,dev,meta=examples(args.smoke)
    print('Rows',meta,flush=True)
    bs,epochs=(16,1) if args.smoke else (112,2)
    peak=.000049
    steps=math.ceil(len(train)/bs)
    recipe=dict(base=PARENT,tokenizer=TOKEN,device=str(device),python=sys.version.split()[0],torch=str(torch.__version__),
                batch=bs,epochs=epochs,seed=SEED,rate=peak,data=meta,source={name:digest(HERE/name) for name in
                ('adapt.py','dialogues.py','../v61/train.py','../v61/lessons.py','../v61/eval/backend.py','../../recall-chat/export.py')})
    def batches(rows,epoch):
        rng=random.Random(SEED+epoch)
        order=list(rows)
        rng.shuffle(order)
        order.sort(key=lambda row:(len(row[0])+len(row[1]))//8)
        blocks=[order[i:i+bs] for i in range(0,len(order),bs)]
        rng.shuffle(blocks)
        for b in blocks:
            yield [torch.from_numpy(a).to(device,non_blocking=True) for a in collate(b)]
    def loss(x,i,j,y):
        with torch.autocast(device.type,dtype=torch.bfloat16,enabled=cuda):
            return F.cross_entropy(net(x,i,j),y)
    @torch.inference_mode()
    def validate():
        net.eval()
        total=n=0
        for b in batches(dev,0):
            size=len(b[-1])
            total+=loss(*b).item()*size;n+=size
        return total/n
    opt=torch.optim.AdamW(net.parameters(),lr=peak,betas=(.9,.95),weight_decay=.04,fused=cuda)
    first=0; best=math.inf; curve=[]
    if (root/'last.pt').exists():
        previous=torch.load(root/'last.pt',map_location='cpu',weights_only=True)
        if previous['recipe']!=recipe:raise ValueError('Changed training inputs. Select another output path.')
        net.load_state_dict(previous['model'])
        opt.load_state_dict(previous['optim'])
        best=previous['best'];curve=previous['curve'];first=len(curve);baseline=previous['baseline']
        del previous
    else:
        baseline=validate()
        print('Starting dev NLL',baseline,flush=True)
    start=time.monotonic()
    for epoch in range(first,epochs):
        torch.manual_seed(SEED+epoch);net.train()
        total=torch.zeros((),device=device);n=0
        for step,b in enumerate(batches(train,epoch),1):
            f=(steps*epoch+step)/(steps*epochs)
            opt.param_groups[0]['lr']=peak*min(1,f/.05)*(.13+.435*(1+math.cos(f*math.pi)))
            opt.zero_grad(set_to_none=True)
            v=loss(*b);v.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
            opt.step()
            total+=v.detach()*len(b[-1]);n+=len(b[-1])
            if step%160==0:print(epoch+1,step,steps,round(total.item()/n,4),round(time.monotonic()-start,1),flush=True)
        score=validate()
        info=dict(epoch=epoch+1,updates=(epoch+1)*steps,trainNLL=total.item()/n,devNLL=score)
        print(info,flush=True)
        assert math.isfinite(score)
        curve.append(info)
        if score<best:
            best=score
            save(dict(recipe=recipe,model=net.state_dict(),metrics=info),root/'best.pt')
        save(dict(recipe=recipe,model=net.state_dict(),optim=opt.state_dict(),curve=curve,best=best,baseline=baseline),root/'last.pt')
    cp=torch.load(root/'best.pt',map_location='cpu',weights_only=True)
    assert cp['recipe']==recipe
    convert(cp['model'],root/'recall.bin')
    record=dict(recipe=recipe,baselineDevNLL=baseline,curve=curve,chosen=cp['metrics'],parameters=49750400,sha256=digest(root/'recall.bin'))
    (root/'writer.json').write_text(json.dumps(record,indent=2)+'\n',encoding='utf8')
    if args.install:
        if args.smoke:raise ValueError('Cannot install smoke weights')
        for name in ['recall.bin','writer.json']:
            temp=HERE/(name+'.new')
            temp.write_bytes((root/name).read_bytes())
            os.replace(temp,HERE/name)
    print('Exported',record['sha256'],flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--device',default='cpu')
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--smoke',action='store_true')
    p.add_argument('--install',action='store_true')
    run(p.parse_args())
