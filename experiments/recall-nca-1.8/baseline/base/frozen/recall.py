"""CPU inference for Recall NCA 1.5. The name index contains strings only."""
from pathlib import Path
import json
import re
import copy
import unicodedata
import numpy as np
from .language import MAX, REL, VAL, ACT, IDS, tokens, normalize

ROOT=Path(__file__).resolve().parent
FIXED=sum(VAL,[])
def find(names,x):
    return next((i for i,val in enumerate(names) if normalize(val)==normalize(x)),-1)

def name_ok(w):
    return (0<len(w)<=32 and normalize(w) not in IDS and
            normalize(w) not in 'unknown conflict he she we you they it someone nobody narrators none'.split()
            and re.fullmatch(r"[^\W\d_]+(?:[-'’][^\W\d_]+)*",w) is not None)


class Network:
    def __init__(self,seed=1):
        weights=json.loads((ROOT/f'runs/seed-{seed}.json').read_text())
        self.t={k:np.array(v) for k,v in weights['text'].items()}
        self.m={k:np.array(v) for k,v in weights['memory'].items()}
        self.gates=np.array(weights['gates'])

    def classify(self,x):
        e=self.t['emb.weight'][[0,0,0]+x+[0,0,0]]
        windows=np.lib.stride_tricks.sliding_window_view(e,7,axis=0).transpose(0,2,1).reshape(len(x),140)
        hidden=np.maximum(0,windows@self.t['hidden.weight'].T+self.t['hidden.bias'])
        tags=hidden@self.t['tag.weight'].T+self.t['tag.bias']
        logits=self.t['cls.weight']@hidden.max(0)+self.t['cls.bias']
        return tags.argmax(1).tolist(),int(logits[:4].argmax()),int(logits[4:].argmax())

    def parse(self,text,people=()):
        t=unicodedata.normalize('NFC',text.strip())
        out=dict(text=text,source='',person='',relation='',value='',act='',error='')
        def fail(msg):return dict(out,error=msg)
        if not t or len(text)>200 or re.search(r"[;.!?]\s*\S|[0-9_]|[^\w\s:,.!?'’‐–—-]",t):
            return fail('Use a single sentence.')
        t=t.replace('’',"'")
        if re.search(r'\b(?:he|she|his|her|they|them|their|him)\b',t,re.I):
            if len(people)!=1:return fail('Specify a name when the reference is ambiguous.')
            t=re.sub(r"\b(?:he|she)'s\b",lambda _:people[0]+' is',t,flags=re.I)
            t=re.sub(r"\b(?:his|her|their)\b(?=\s+(?:favourite|favorite|job|occupation|home|location)\b)",
                     lambda _:people[0]+"'s",t,flags=re.I)
            t=re.sub(r'\b(?:he|she|him|her|them)\b',lambda _:people[0],t,flags=re.I)
        if re.search(r"\bif\b",t,re.I) and not re.search(r"\b(?:wonder|what|not sure) if\b",t,re.I):
            return fail('Conditional claims are unsupported.')
        if re.search(r"\b(never|no|neither|nor|cannot|can't|isn't|don't|doesn't|won't|wasn't|and|or|but|unless|without)\b|\bnot\b(?!\s+sure if)",t,re.I):
            return fail('Negation and combined statements are unsupported.')
        if not re.match(r"^(what|who|whom|where|which|hey|please|remind|do you|can you)\b",t,re.I) and ':' not in t and not re.match(
                r"^(according to |[\w'-]+ (?:says|said|reports|told|thinks|withdraws|retracts)\b)",t,re.I):
            t='Narrator: '+t
        words=tokens(t)
        if not 1<=len(words)<=MAX:return fail('Use up to 24 words.')
        x=[IDS.get(normalize(w),1) for w in words]
        roles,a,r=self.classify(x)
        if any(find(FIXED,w)>=0 and tag!=3 for w,tag in zip(words,roles)):
            return fail('Unbound value in this sentence.')
        if any(i==1 and tag==0 for i,tag in zip(x,roles)):return fail('Unrecognised wording.')
        fields=[[v for tag,v in zip(roles,words) if tag==i] for i in (1,2,3)]
        if any(len(f)>1 for f in fields):return fail('Use one name per role.')
        source,p,v=[f[0] if f else '' for f in fields]
        if not p and (IDS['i'] in x or IDS['my'] in x):p=source
        if not name_ok(p) or source and not name_ok(source) or not source and a<2:
            return fail('Missing or unsupported name.')
        if a in (0,2):
            if r<3:
                j=find(VAL[r],v)
                v=VAL[r][j] if j>=0 else ''
            if not v or r>=3 and not name_ok(v):return fail('Missing or unsupported value.')
        elif v:return fail('Ambiguous sentence.')
        if a==0 and '?' in t:return fail('A question cannot record a claim.')
        return dict(out,source=source,person=p,relation=REL[r],value=v,act=ACT[a])

    def read(self,rows):
        x=rows.sum(-2,dtype=np.float64).clip(0,1)
        m=self.m
        z=np.tanh(x.sum(-1,keepdims=True)@m['status.0.weight'].T+m['status.0.bias'])
        special=z@m['status.2.weight'].T+m['status.2.bias']
        logits=np.concatenate((x*m['candidate.weight'][0,0]+m['candidate.bias'][0],special),axis=-1)
        y=np.exp(logits-logits.max(-1,keepdims=True))
        return y/y.sum(-1,keepdims=True)


class Session:
    """Recurrent grid. Phase stores seven consecutive local pulses on equal-distance diagonals."""
    def __init__(self,net=None,capacity=16,exchange=True):
        self.net=net if net is not None else Network()
        self.capacity=capacity
        self.people=[]
        self.sources=[]
        self.bank=np.zeros((16,capacity,6,8,12+capacity),np.float32)
        self.phase=[None]*7
        self.ticks=0
        self.clamp=set()
        self.exchange=exchange
        self.dirty=set()
        self.diagonals=[[i for i in range(16) if i//4+i%4==d] for d in range(7)]
        self.north=np.array([i-4 if i>=4 else max(0,i-1) for i in range(16)])
        self.west=np.array([i-1 if i%4 else max(0,i-4) for i in range(16)])

    def copy(self):
        new=copy.copy(self)
        for k in ['bank','people','sources','phase','clamp','dirty']:
            setattr(new,k,getattr(self,k).copy())
        return new

    def tick(self,pulse=None,protect=False):
        self.ticks+=1
        self.phase=[pulse]+self.phase[:-1]
        # Exact optimisation. Skip diffusion only for spatially uniform fields.
        if self.exchange:
            for p,r in self.dirty:
                x=self.bank[:,p,r]
                x[:]=.8*x+.1*(x[self.north]+x[self.west])
        for d,msg in enumerate(self.phase):
            if msg is None:continue
            p,r,s,a,v=msg
            if p<0 or s<0 or (protect and a==3):continue
            w,e=self.net.gates[a]
            if not e and (v<0 or not w):continue
            cells=self.diagonals[d]
            row=self.bank[cells,p,r,s]
            row*=1-e
            if v>=0:row[:,v]+=w
            self.bank[cells,p,r,s]=row
            self.dirty.add((p,r))
        if self.clamp:self.bank[list(self.clamp)]=0
        if self.dirty and not self.clamp:
            for p,r in tuple(self.dirty):
                x=self.bank[:,p,r]
                if np.all(x==x[0]):self.dirty.discard((p,r))

    def wait(self,n):
        if type(n)!=int or n<0:raise ValueError('Invalid wait')
        for _ in range(n):self.tick()

    def value(self,v,r):
        if r<3:
            j=find(VAL[r],v)
            return 4*r+j if j>=0 else -1
        j=find(self.people,v)
        return 12+j if j>=0 else -1

    def put(self,record):
        if record['error']:return record
        a=ACT.index(record['act'])
        r=REL.index(record['relation'])
        name,source,v=(record[k] for k in ('person','source','value'))
        s=find(self.sources,source)
        if a==0:
            new=[]
            for item in ([name] if r<3 else [name,v]):
                if find(self.people+new,item)<0:new.append(item)
            if len(self.people)+len(new)>self.capacity:return dict(record,error='No free person slot.')
            if s<0 and len(self.sources)>=8:return dict(record,error='No free source slot.')
            if s<0:
                s=len(self.sources);self.sources.append(source)
            self.people.extend(new)
        self.tick((find(self.people,name),r,s if a==1 else max(0,s),a,-1 if a%2 else self.value(v,r)))
        return record

    def tell(self,text):return self.put(self.net.parse(text,self.people))

    @property
    def labels(self):
        return FIXED+self.people+['Unused '+str(i+1) for i in range(len(self.people),self.capacity)]+['Unknown','Conflict']

    def ask(self,text,mode='live'):
        q=self.net.parse(text,self.people)
        if q['error'] or q['act']!='ask':raise ValueError(q['error'] or 'Please ask a question.')
        return self.query(q['person'],q['relation'],mode)

    def query(self,person,relation,mode='live'):
        if mode not in ('live','copy','protected'):raise ValueError(mode)
        if mode=='copy':
            branch=self.copy()
            self.wait(7)
            return branch.query(person,relation)
        p,r=find(self.people,person),REL.index(relation)
        self.tick((p,r,0,3,-1),mode=='protected')
        for _ in range(6):self.tick(protect=mode=='protected')
        p,r=self.phase[6][:2]
        row=self.bank[-1,p,r] if p>=0 else np.zeros_like(self.bank[-1,0,0])
        probs=self.net.read(row)
        return self.labels[int(probs.argmax())],probs

    def board(self):
        """Probe all addresses on a disposable branch after equal routing time."""
        b=self.copy()
        b.wait(7)
        return np.array(b.labels)[b.net.read(b.bank[-1,:len(b.people)]).argmax(-1)]

    def edit(self,person,relation,source,value,cells,alpha=1.):
        p,r,s=find(self.people,person),REL.index(relation),find(self.sources,source)
        v=self.value(value,r)
        if min(p,s,v)<0 or not 0<=alpha<=1:raise ValueError('Invalid edit')
        target=np.zeros(12+self.capacity,np.float32)
        target[v]=1
        cells=list(cells)
        if any(not 0<=i<16 for i in cells):raise ValueError('Invalid cell')
        old=self.bank[cells,p,r,s]
        self.bank[cells,p,r,s]=old+alpha*(target-old)
        self.dirty.add((p,r))

    def transplant(self,donor,person,relation,source,cells,alpha=1.):
        """Project a real source field between registries in different allocation orders."""
        p,r,s=find(self.people,person),REL.index(relation),find(self.sources,source)
        q,u=find(donor.people,person),find(donor.sources,source)
        cells=list(cells)
        if min(p,s,q,u)<0 or not 0<=alpha<=1 or any(not 0<=i<16 for i in cells):
            raise ValueError('Invalid projection')
        old=self.bank[cells,p,r,s]
        raw=donor.bank[cells,q,r,u]
        target=np.zeros_like(old)
        target[:,:12]=raw[:,:12]
        for j,name in enumerate(donor.people):
            if raw[:,12+j].any():
                i=find(self.people,name)
                if i<0:raise ValueError('Object is not registered in recipient')
                target[:,12+i]=raw[:,12+j]
        self.bank[cells,p,r,s]=old+alpha*(target-old)
        self.dirty.add((p,r))

    def damage(self,cells,permanent=False):
        cells=list(cells)
        if any(not 0<=i<16 for i in cells):raise ValueError('Invalid cell')
        self.bank[cells]=0
        if permanent:self.clamp.update(cells)
        self.dirty.update(zip(*np.where(self.bank.any(axis=(0,3,4)))))

    def reuse(self,old,new):
        i=find(self.people,old)
        if i<0 or not name_ok(new) or find(self.people,new)>=0:raise ValueError('Invalid reuse')
        self.wait(6)
        self.phase=[None]*7
        self.bank[:,i]=0
        self.bank[...,12+i]=0
        self.people[i]=new

    def save(self,path):
        meta=dict(people=self.people,sources=self.sources,ticks=self.ticks,clamp=list(self.clamp),
                  phase=self.phase,exchange=self.exchange)
        np.savez_compressed(path,bank=self.bank,meta=json.dumps(meta))

    @classmethod
    def load(cls,path,net=None):
        with np.load(path,allow_pickle=False) as f:
            meta=json.loads(str(f['meta']))
            bank=f['bank']
        obj=cls(net,bank.shape[1])
        if obj.bank.shape!=bank.shape:raise ValueError('Invalid bank dimensions')
        obj.bank=bank
        obj.__dict__.update({k:meta[k] for k in ('people','sources','ticks','exchange','phase')})
        obj.clamp=set(meta['clamp'])
        obj.dirty.update(zip(*np.where(bank.any(axis=(0,3,4)))))
        return obj


if __name__=='__main__':
    grid=Session()
    for line in ['Noor: Zoë trusts Émile.','Jin says Zoë trusts Émile.','Ana: Zoë trusts Søren.',
                 'Who does Zoë trust?', 'Ana: I retract my claim about who Zoë trusts.', 'Who does Zoë trust?']:
        if line.endswith('?'):print(line,grid.ask(line)[0])
        else:print(grid.tell(line))
