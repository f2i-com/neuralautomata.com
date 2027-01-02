"""Can we locate the uncertain side detail? Trained after the first 1.9 evaluation."""
import base64,json,re
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
from language19 import DETAILS,stream
from lnca.io import ROOT,digest,write
from train19 import Features,TOKEN,markers,context
from writer18 import prepare

PATH=ROOT/'guard/detail.npz'
WINDOW=[0,-1,1,-2,2,-3,3,-4,4]
DISTANT=[0,-3,3]
LIMIT=.85
STEP,BATCH=800,96
TARGET=re.compile(r'\b(?:'+ '|'.join(map(re.escape,sorted(DETAILS+['the color of the car'],key=len,reverse=True)))+r')\b',re.I)

class Locator(nn.Module):
    def __init__(self):
        super().__init__()
        self.word=nn.Linear(448,48)
        self.local=nn.Linear(48*len(WINDOW),56)
        self.context=nn.Linear(56*len(DISTANT),40)
        self.score=nn.Linear(40,1)
    def forward(self,x):
        mask=x.abs().sum(-1,keepdim=True).ne(0)
        w=self.word(x).relu()*mask
        z=self.local(context(w,WINDOW)).relu()*mask
        h=self.context(context(z,DISTANT)).relu()
        return self.score(h).squeeze(-1)

def training_data():
    lex=Features()
    people={'Ada':'P3','Bea':'P1'}
    n=STEP*BATCH
    ids=np.zeros((n,80),np.int32)
    targets=np.zeros((n,80),np.float32)
    lut={}
    for i,(text,kind,_,_) in enumerate(stream(11,n)):
        args,map_=markers(text,people)
        spans=[]
        if kind==1:
            for m in TARGET.finditer(text):
                spans.append((m.start()+4*int(m[0].lower().startswith('the ')),m.end()))
            assert spans,text
        for j,m in enumerate(TOKEN.finditer(text)):
            key=m[0].casefold()
            slot=map_.get(key)
            if slot:key='<'+slot+'>'
            if key not in lut:lut[key]=(len(lut)+1,m[0],{m[0]:slot} if slot else {})
            ids[i,j]=lut[key][0]
            targets[i,j]=any(a<=m.start() and m.end()<=b for a,b in spans)
    lex.extract([(w,mapping) for _,w,mapping in lut.values()])
    bank=np.stack([np.zeros(448,np.float32),*(lex.cache[k] for k in lut)])
    n=int((ids!=0).sum(1).max())
    return bank,ids[:,:n],targets[:,:n]

def train():
    device='cuda:0' if torch.cuda.is_available() else 'cpu'
    torch.manual_seed(1109)
    bank,ids,y=[torch.as_tensor(x,device=device) for x in training_data()]
    model=Locator().to(device)
    opt=torch.optim.AdamW(model.parameters(),lr=.002)
    schedule=torch.optim.lr_scheduler.CosineAnnealingLR(opt,STEP,eta_min=.0001)
    history=[]
    for i in range(STEP):
        s=slice(i*BATCH,(i+1)*BATCH)
        z=model(F.dropout(bank[ids[s]],.05))
        w=ids[s].ne(0)
        loss=(w*F.binary_cross_entropy_with_logits(z,y[s],reduction='none')*(1+4*y[s])).sum()/w.sum()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step();schedule.step()
        if (i+1)%100==0:history.append(loss.item())
    np.savez(PATH,**{k:v.cpu().numpy() for k,v in model.state_dict().items()})
    report=dict(seed=1109,stream=11,examples=STEP*BATCH,tokens=int((ids>0).sum()),labelled=int(y.sum()),
                loss=history,parameters=sum(v.numel() for v in model.parameters()),sha=digest(PATH))
    write(ROOT/'results/fit-detail.json',report)
    print(report)

def load():
    model=Locator()
    with np.load(PATH,allow_pickle=False) as f:
        model.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return model.eval()

def export():
    h=dict(limit=LIMIT,window=WINDOW,distant=DISTANT,weights={
        k:base64.b64encode(v.numpy().astype('<f4').tobytes()).decode() for k,v in load().state_dict().items()})
    return ('window.DETAIL19='+json.dumps(h,separators=(',',':'))+';\n').encode()

def locate(meta,logits):
    (q,_),args,_=meta
    words=list(TOKEN.finditer(q))
    skip={a[0] for a in args}
    scores=[float(z) if j not in skip and words[j][0].isalnum() else 0.
            for j,z in enumerate(logits[:len(words)].double().sigmoid())]
    i=max(range(len(scores)),key=scores.__getitem__)
    span=None
    if scores[i]>=LIMIT:
        lo=hi=i
        while lo>0 and scores[lo-1]>=LIMIT:lo-=1
        while hi+1<len(scores) and scores[hi+1]>=LIMIT:hi+=1
        span=[words[lo].start(),words[hi].end()]
    return dict(required=True,found=span is not None,span=span,score=scores[i],allow=span is not None)

class Detail:
    def __init__(self,features=None):
        self.model=load()
        self.features=features or Features()

    @torch.inference_mode()
    def check(self,decisions,registries):
        out=[dict(required=False,found=False,span=None,score=0.,allow=d['approved']) for d in decisions]
        todo=[(j,prepare(d['text'],reg,d['action'][1],d['year']))
              for j,(d,reg) in enumerate(zip(decisions,registries,strict=True)) if d['approved'] and d['kind']=='aside']
        for i in range(0,len(todo),128):
            batch=todo[i:i+128]
            rec=self.features.extract([m[0] for j,m in batch])
            logits=self.model(self.features.matrix(rec)[:,:,:448])
            for (j,m),z in zip(batch,logits,strict=True):out[j]=locate(m,z)
        return out

if __name__=='__main__':
    torch.set_num_threads(2)
    train()
    (ROOT/'viewer/review/heads.js').write_bytes(export())
