"""Local supervised adaptation of the released scratch-trained Recall writer."""
import argparse, hashlib, json, math, random, os, sys, time, tempfile
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from tokenizers import Tokenizer

HERE=Path(__file__).resolve().parent
RELEASE=HERE.parents[1]/'recall-chat'
WORK=HERE.parents[3]
PARENT=WORK/'recall5-runs/v6/language/full-individual/final.pt'
PRACTICE=PARENT.parents[1]/'practice.jsonl'
sys.path.insert(0,str(RELEASE))
from export import convert, digest
SHA='84355990bf18ed17a20943e08cb50b655c534bf9d04f2d2e7c3ca340e59c9f2f'
BASE='5fb0e1eb2b8bdd6d4a503fdc8ca72d39365792e17a65ce2db2a556afa475c691'
TOKEN='82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089'
SEED=610019

class Norm(nn.Module):
    def __init__(self):
        super().__init__()
        self.scale=nn.Parameter(torch.ones(640))
    def forward(self,x):
        return F.rms_norm(x,(640,),self.scale.to(x.dtype),eps=1e-5)

class Layer(nn.Module):
    def __init__(self):
        super().__init__()
        self.a,self.b=Norm(),Norm()
        self.qkv=nn.Linear(640,1920,bias=False)
        self.mix=nn.Linear(640,640,bias=False)
        self.expand=nn.Linear(640,1880,bias=False)
        self.reduce=nn.Linear(1880,640,bias=False)
        self.mask=nn.Dropout(.055)
    def forward(self,x,c,s):
        b,t,_=x.shape
        q,k,v=self.qkv(self.a(x)).view(b,t,3,10,64).permute(2,0,3,1,4).unbind()
        def rotate(z):
            u,w=z[...,::2],z[...,1::2]
            return torch.stack([u*c-w*s,u*s+w*c],-1).flatten(-2).to(z.dtype)
        a=F.scaled_dot_product_attention(rotate(q),rotate(k),v,is_causal=True)
        x=x+self.mask(self.mix(a.transpose(1,2).reshape(b,t,640)))
        return x+self.mask(self.reduce(F.relu(self.expand(self.b(x)))))

class Writer(nn.Module):
    def __init__(self):
        super().__init__()
        self.token=nn.Embedding(4096,640)
        self.blocks=nn.ModuleList(Layer() for _ in range(11))
        self.final=Norm()
        self.read=nn.Linear(640,4096,bias=False)
        a=torch.arange(256)[:,None]*(1000**(-torch.arange(0,64,2)/64))
        self.register_buffer('cos',a.cos(),persistent=False)
        self.register_buffer('sin',a.sin(),persistent=False)
    def forward(self,x,i,j):
        t=x.shape[1]
        h=self.token(x)
        if torch.is_autocast_enabled(): h=h.bfloat16()
        for layer in self.blocks:h=layer(h,self.cos[:t],self.sin[:t])
        return self.read(self.final(h[i,j]))

def parent(path,folder):
    if digest(RELEASE/'tokenizer.json')!=TOKEN or digest(RELEASE/'recall.bin')!=BASE:
        raise RuntimeError('Release modified')
    if digest(path)!=SHA:raise RuntimeError('Unexpected FP32 checkpoint')
    saved=torch.load(path,map_location='cpu',weights_only=True)
    assert saved['meta']['recipe']['tokenizer']==TOKEN
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        q=Path(tmp)/'parent.bin'
        convert(saved['model'].copy(),q)
        assert digest(q)==BASE
    net=Writer()
    net.load_state_dict(saved['model'],strict=True)
    print('Verified parent FP32 -> identical packed bytes',BASE,flush=True)
    return net

def collate(data):
    w=max(len(x)+len(y)-1 for x,y in data)
    ids=np.zeros((len(data),w),np.int32)
    labels=np.zeros_like(ids)
    for j,(x,y) in enumerate(data):
        ids[j,:len(x)+len(y)-1]=x+y[:-1]
        labels[j,len(x)-1:len(x)+len(y)-1]=y
    i,j=np.nonzero(labels)
    return ids,i,j,labels[i,j].astype(np.int64)

def examples(out,smoke):
    from lessons import curriculum
    from functools import lru_cache
    from collections import Counter
    tok=Tokenizer.from_file(str(RELEASE/'tokenizer.json'))
    tok.encode_special_tokens=True
    @lru_cache(120000)
    def enc(s):return tok.encode(s).ids
    def row(hist,q,a):
        xx=[1,*enc(q),2]
        for u,v in reversed(hist[-12:]):
            prev=[1,*enc(u),2,*enc(v),3]
            if len(prev)+len(xx)>160:break
            xx=prev+xx
        yy=enc(a)+[3]
        assert len(xx)<=160 and len(yy)<=96 and len(yy)>1 and min(yy[:-1])>=5
        return xx,yy
    rng=random.Random(SEED)
    train=[]; dev=[]; counts=Counter()
    if digest(PRACTICE)!='badd87d9a36778e218acaf95961d4bb97c0de00c114bf6ba34586bb71e9ab681':
        raise RuntimeError('Replay data changed')
    for line in rng.sample(PRACTICE.read_text(encoding='utf8').splitlines(),32 if smoke else 12000):
        pair=json.loads(line)
        for side in ['left','right']:
            e=pair[side]
            train.append(row(e['history'],e['prompt'],e['reply']))
            counts['replay']+=1
    for split,lst in [('train',train),('dev',dev)]:
        for kind,h,q,a in curriculum(split,smoke):
            lst.append(row(h,q,a))
            counts[split+'/'+kind]+=1
    def fingerprint(x):return hashlib.sha256(bytes(np.array(x,np.uint16))).digest()
    held={fingerprint(x) for x,_ in dev}
    n=len(train)
    train=[(x,y) for x,y in train if fingerprint(x) not in held]
    rng.shuffle(train)
    def key(rows):
        h=hashlib.sha256()
        for x,y in rows:h.update(fingerprint(x+y))
        return h.hexdigest()
    meta=dict(counts=dict(counts),train=len(train),dev=len(dev),removed=n-len(train),training=key(train),
              development=key(dev),replyTokens=sum(len(y) for x,y in train),
              inputs=sum(len(x) for x,y in train),replay=digest(PRACTICE))
    print(meta,flush=True)
    return train,dev,meta

def save(obj,p):
    t=p.with_suffix(p.suffix+'.tmp')
    torch.save(obj,t)
    os.replace(t,p)

def train(opts):
    out=opts.out
    out.mkdir(exist_ok=True,parents=True)
    torch.set_num_threads(5)
    torch.manual_seed(SEED)
    net=parent(opts.parent,out)
    if opts.parent_only:return
    train,dev,data=examples(out,opts.smoke)
    device=torch.device(opts.device)
    cuda=device.type=='cuda'
    if cuda:torch.cuda.set_device(device)
    net=net.to(device)
    opt=torch.optim.AdamW(net.parameters(),lr=opts.lr,betas=(.9,.95),weight_decay=.04,fused=cuda)
    bs=16 if opts.smoke else opts.batch
    epochs=1 if opts.smoke else opts.epochs
    recipe=dict(data=data,parent=SHA,base=BASE,tokenizer=TOKEN,seed=SEED,batch=bs,epochs=epochs,
                lr=opts.lr,version=str(torch.__version__),device=str(device),source={p:digest(HERE/p) for p in ['train.py','lessons.py']})
    steps=math.ceil(len(train)/bs)
    best=math.inf; curve=[]; start=0
    if (out/'last.pt').exists():
        last=torch.load(out/'last.pt',map_location='cpu',weights_only=True)
        if last['recipe']!=recipe:raise RuntimeError('Use a fresh output directory for this run')
        net.load_state_dict(last['model'])
        opt.load_state_dict(last['optim'])
        start=last['epoch']
        best=last['best'];curve=last['curve']
        print('Resumed',start,flush=True)
        del last
    def batches(rows,e):
        rng=random.Random(SEED+e)
        order=rows.copy()
        rng.shuffle(order)
        order.sort(key=lambda t:(len(t[0])+len(t[1]))//8)
        chunks=[order[i:i+bs] for i in range(0,len(order),bs)]
        rng.shuffle(chunks)
        for chunk in chunks:
            yield [torch.from_numpy(a).to(device,non_blocking=True) for a in collate(chunk)]
    def objective(xx,i,j,y):
        with torch.autocast(device.type,enabled=cuda,dtype=torch.bfloat16):
            z=net(xx,i,j)
            return F.cross_entropy(z,y)
    @torch.no_grad()
    def validate():
        net.eval()
        v=0.;n=0
        for inputs in batches(dev,0):
            size=len(inputs[-1])
            v+=objective(*inputs).item()*size;n+=size
        return v/n
    if not start:print('Parent development NLL',validate(),flush=True)
    begin=time.perf_counter()
    for e in range(start,epochs):
        torch.manual_seed(SEED+e)
        net.train()
        total=torch.zeros((),device=device)
        n=0
        for j,inputs in enumerate(batches(train,e)):
            k=e*steps+j+1
            frac=k/(steps*epochs)
            opt.param_groups[0]['lr']=opts.lr*min(1.,frac/.055)*(.15+.85*.5*(1+math.cos(frac*math.pi)))
            opt.zero_grad(set_to_none=True)
            loss=objective(*inputs)
            loss.backward()
            nn.utils.clip_grad_norm_(net.parameters(),1.)
            opt.step()
            total+=loss.detach()*len(inputs[-1]);n+=len(inputs[-1])
            if j%100==0:print(e+1,j+1,'/',steps,'running NLL',round(total.item()/n,5),'seconds',round(time.perf_counter()-begin,1),flush=True)
        v=validate()
        assert math.isfinite(v)
        info=dict(epoch=e+1,updates=k,trainNLL=total.item()/n,devNLL=v)
        print(info,flush=True)
        curve.append(info)
        if v<best:
            best=v
            save(dict(model=net.state_dict(),recipe=recipe,metrics=info),out/'best.pt')
        save(dict(model=net.state_dict(),recipe=recipe,optim=opt.state_dict(),best=best,epoch=e+1,curve=curve),out/'last.pt')
    chosen=torch.load(out/'best.pt',map_location='cpu',weights_only=True)
    assert chosen['recipe']==recipe
    state=chosen['model']
    convert(state,out/'recall.bin')
    report=dict(recipe=recipe,curve=curve,chosen=chosen['metrics'],parameters=49750400,sha256=digest(out/'recall.bin'))
    (out/'writer.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
    print('Packed',report['sha256'],flush=True)
    if opts.install:
        assert not opts.smoke
        for name in ['recall.bin','writer.json']:
            tmp=HERE/(name+'.new')
            tmp.write_bytes((out/name).read_bytes())
            os.replace(tmp,HERE/name)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--parent',type=Path,default=PARENT)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--smoke',action='store_true')
    p.add_argument('--parent-only',action='store_true')
    p.add_argument('--device',default='cpu')
    p.add_argument('--epochs',type=int,default=2)
    p.add_argument('--batch',type=int,default=120)
    p.add_argument('--lr',type=float,default=.000065)
    p.add_argument('--install',action='store_true')
    opts=p.parse_args()
    train(opts)
