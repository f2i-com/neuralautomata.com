"""Contextual word roles plus a deterministic traversal of predicted unary phrases."""
import re,math,base64,json
from pathlib import Path
import torch
from torch import nn
import torch.nn.functional as F
import numpy as np
from flex import GOALS
from lnca.io import ROOT
from lnca.planner import EDGES
from lnca.roles import Features,SIZE
from lnca.tokens import PERSON,I

LABELS=['skip','open',*EDGES,*('prefix:'+x for x in EDGES),*GOALS]
GOAL=8
BOUNDARIES=set(['.',',','?','!',';',':','then','and','next'])
DEFAULT='varied-11'

def reorder(tags,mode='nested'):
    """Resolve each phrase from its innermost noun outward. A suffix slot consumes one active link."""
    result=[]
    stack=[]
    after=[]
    def close():
        if mode=='flat':
            result.extend(sorted(after+[i for i in stack if i is not None]))
        else:
            j=0
            for i in reversed(stack):
                if i is not None:result.append(i)
                elif j<len(after):result.append(after[j]);j+=1
            result.extend(after[j:])
        stack.clear()
        after.clear()
    for i,t in enumerate(tags):
        if t['word'].casefold() in BOUNDARIES:close()
        if t['role']=='open':stack.append(None)
        if t['role']=='prefix':stack.append(i)
        if t['role']=='link':after.append(i)
    close()
    if mode=='reverse':result.reverse()
    return result

def roles(record,y):
    words,keys,starts=record
    y=y[:len(words)]
    regular=y[:,:GOAL].argmax(1)
    margin=y[:,GOAL:]-y[:,:GOAL].max(1,keepdims=True)
    target,col=divmod(int(margin.argmax()),len(GOALS))
    if margin[target,col]<=0:target=-1
    known=dict(starts)
    tags=[]
    for i,w in enumerate(words):
        k=regular[i]
        if i in known:role,emit='start',known[i]
        elif i==target:role,emit='target',GOALS[col]
        elif k==1:role,emit='open',''
        elif k>=5:role,emit='prefix',EDGES[k-5]
        elif k>=2:role,emit='link',EDGES[k-2]
        else:role,emit='',''
        tags.append(dict(word=w,role=role,emit=emit,step=0))
    return tags,target

def interpret(record,y,limit=6,mode='nested'):
    tags,target=roles(record,y)
    starts=record[2]
    order=reorder(tags,mode)
    if len(starts)!=1 or target<0 or target in dict(starts) or len(order)>=limit:return None,tags
    for k,t in enumerate(order+[target],1):tags[t]['step']=k
    return (starts[0][1],[tags[i]['emit'] for i in order+[target]]),tags

class Syntax(nn.Module):
    def __init__(self,arm='syntax'):
        super().__init__()
        self.arm=arm
        self.word=nn.Linear(SIZE,96)
        self.local=nn.Linear(96*5,96)
        self.summary=nn.Linear(96,96,bias=False)
        self.output=nn.Linear(96,len(LABELS))
    def forward(self,x):
        if self.arm=='chars':x=F.pad(x[:,:,192:],(192,0))
        live=(x[:,:,-3:].sum(-1,keepdim=True)>0)
        z=self.word(x).relu()*live
        padded=F.pad(z,(0,0,2,2))
        h=self.local(torch.cat([padded[:,i:i+z.size(1)] for i in (2,1,3,0,4)],dim=2))
        h=h+self.summary(z.amax(1,keepdim=True))
        return self.output(h.relu()+z)

class Lexicon(Features):
    def extract(self,items,token_limit=1024):
        new={}
        data=[]
        for text,reg in items:
            words=re.findall(r"[^\W_]+|[^\w\s]",text)
            if not words or len(words)>token_limit or any(len(w)>40 for w in words):
                raise ValueError('Invalid or excessively long question')
            lookup={k.casefold():v for k,v in reg.items()}
            keys=[]
            starts=[]
            for j,w in enumerate(words):
                k=w.casefold()
                if k in lookup:
                    slot=lookup[k]
                    starts.append((j,slot))
                    short=PERSON[int(slot[1:])%12]
                    k='<'+short+'>'
                    if k not in self.tokens:self.tokens[k]=(I['BOS'],I[short],I['ACT'])
                elif k not in self.tokens:
                    self.tokens[k]=(I['BOS'],*self.reader.c.text(w),I['ACT'])
                if k not in self.cache:new[k]=self.tokens[k]
                keys.append(k)
            data.append((words,keys,starts))
        self.add(new)
        return data

class Reader13:
    def __init__(self,name=DEFAULT,features=None):
        self.features=features or Lexicon()
        self.model=Syntax(name.rsplit('-',1)[0])
        with np.load(ROOT/f'weights/{name}.npz',allow_pickle=False) as f:
            self.model.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
        self.model.eval()
    @torch.inference_mode()
    def infer(self,items,limit=6,mode='nested'):
        if not 1<=limit<=64:raise ValueError('Expected 1 to 64 reads.')
        out=[]
        chunk=128 if limit<=6 else 24
        for offset in range(0,len(items),chunk):
            records=self.features.extract(items[offset:offset+chunk],80 if limit<=6 else 1024)
            y=self.model(self.features.matrix(records)).numpy()
            out.extend(interpret(r,a,limit,mode) for r,a in zip(records,y))
        return out

def export(name=DEFAULT):
    with np.load(ROOT/f'weights/{name}.npz',allow_pickle=False) as f:
        weights={k:base64.b64encode(f[k].astype('<f4').tobytes()).decode() for k in f}
    return ('window.SYNTAX13='+json.dumps(dict(name=name,labels=LABELS,boundaries=sorted(BOUNDARIES),weights=weights),separators=(',',':'))+';\n').encode()
if __name__=='__main__':(ROOT/'viewer/syntax.js').write_bytes(export())
