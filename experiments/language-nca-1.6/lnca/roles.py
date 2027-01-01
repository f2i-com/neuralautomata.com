"""Shared word features, contextual word roles and one deferred goal."""
import math,re
import torch
from torch import nn
import torch.nn.functional as F
import numpy as np
from .planner import EDGES,load_planner,units
from .tokens import ROOT,PERSON,FIELDS,I
LABELS=['blank',*EDGES,*FIELDS]
BASE=ROOT/'weights/extended-11.npz'
SIZE=192+256+3

def spelling(word):
    # Normalised character bigrams through four-grams.
    x=np.zeros(256,np.float32)
    chars='^'+word.casefold()+'$'
    for i in range(len(chars)):
        h=0
        for j,c in enumerate(chars[i:i+4]):
            h=(h*131+ord(c))&255
            if j:x[h]+=1
    return x/max(float(np.linalg.norm(x)),1)*5

class Features:
    def __init__(self,device='cpu'):
        self.reader=load_planner(BASE,device)
        self.cache={}
        self.tokens={}
    def extract(self,items):
        data=[]
        new={}
        for q,reg in items:
            raw=re.findall(r"[^\W_]+|[^\w\s]",q)
            if not raw or len(raw)>80 or any(len(w)>40 for w in raw):raise ValueError('Enter one short question.')
            lookup={k.casefold():v for k,v in reg.items()}
            keys=[]
            for w in raw:
                key=w.casefold()
                slot=lookup.get(key)
                key=('<'+slot+'>') if slot else key
                if key not in self.tokens:
                    self.tokens[key]=(I['BOS'],*([I[slot]] if slot else self.reader.c.text(w)),I['ACT'])
                keys.append(key)
                if key not in self.cache:new[key]=self.tokens[key]
            starts=[(j,lookup[w.casefold()]) for j,w in enumerate(raw) if w.casefold() in lookup]
            data.append((raw,keys,starts))
        self.add(new)
        return data
    @torch.inference_mode()
    def add(self,new):
        model=self.reader.m
        for i in range(0,len(new),256):
            keys=list(new)[i:i+256]
            n=max(len(new[k]) for k in keys)
            m=self.reader.tensor([list(new[k])+[0]*(n-len(new[k])) for k in keys])
            y=model(m).cpu().numpy()
            for a,k in enumerate(keys):
                end=len(new[k])-1
                vec=y[a,end-1:end+1].copy()
                vec/=np.maximum(np.linalg.norm(vec,axis=1,keepdims=True),1e-6)
                self.cache[k]=np.concatenate([vec.flatten()*5,spelling(k)])
    def matrix(self,records):
        n=max(len(r[0]) for r in records)
        batch=np.zeros((len(records),n,SIZE),np.float32)
        for i,(words,keys,starts) in enumerate(records):
            j=starts[0][0] if starts else -1
            for t,key in enumerate(keys):
                batch[i,t,:-3]=self.cache[key]
                batch[i,t,-3+int(t>=j)+int(t>j)]=3
        return torch.from_numpy(batch)

class Head(nn.Module):
    def __init__(self,variant='context'):
        super().__init__()
        self.variant=variant
        self.word=nn.Linear(SIZE,96)
        self.context=nn.Linear(96*3,96)
        self.output=nn.Linear(96,len(LABELS))
        if variant.startswith('pooled'):self.summary=nn.Linear(96,96,bias=False)
    def forward(self,x):
        if self.variant in ('spelling','pooled_chars'):x=F.pad(x[:,:,192:],(192,0))
        if self.variant=='pooled_decoder':x=torch.cat([x[:,:,:192],torch.zeros_like(x[:,:,192:448]),x[:,:,448:]],dim=2)
        z=self.word(x).relu()*(x[:,:,-3:].sum(-1,keepdim=True)>0)
        if self.variant=='local':a=b=torch.zeros_like(z)
        else:
            a=F.pad(z[:,:-1],(0,0,1,0))
            b=F.pad(z[:,1:],(0,0,0,1))
        h=self.context(torch.cat([z,a,b],dim=2))
        if self.variant.startswith('pooled'):h=h+self.summary(z.amax(1,keepdim=True))
        h=h.relu()
        return self.output(h+z)

def decode(record,logits):
    words,keys,starts=record
    y=logits[:len(words)]
    ordinary=y[:,:4].argmax(1)
    score=y[:,4:]-y[:,:4].max(1,keepdims=True)
    target,col=divmod(int(score.argmax()),len(FIELDS))
    if score[target,col]<=0:target=-1
    links=[]
    details=[]
    known=dict(starts)
    for t,w in enumerate(words):
        if t in known:role,emit='start',known[t]
        elif t==target:role,emit='target',FIELDS[col]
        elif ordinary[t]>0:
            role,emit='link',EDGES[ordinary[t]-1]
            links.append(emit)
        else:role,emit='',''
        details.append(dict(word=w,role=role,emit=emit))
    valid=len(starts)==1 and 0<=target and target not in known and len(links)<6
    return ((starts[0][1],links+[FIELDS[col]]) if valid else None),details

def load_head(name):
    m=Head(name.rsplit('-',1)[0])
    with np.load(ROOT/f'weights/{name}.npz',allow_pickle=False) as f:
        m.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
    return m.eval()

class Reader12:
    def __init__(self,name='pooled-11',features=None):
        self.features=features or Features()
        self.model=load_head(name)
    @torch.inference_mode()
    def infer(self,items):
        result=[]
        for i in range(0,len(items),256):
            records=self.features.extract(items[i:i+256])
            y=self.model(self.features.matrix(records)).numpy()
            result.extend(decode(r,z) for r,z in zip(records,y))
        return result
