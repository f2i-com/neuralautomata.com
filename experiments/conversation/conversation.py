"""Recall 4. Shared local update with separate person and topic routes."""
from pathlib import Path
import sys
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

sys.path.append(str(Path(__file__).resolve().parents[1]/'discourse'))
import discourse as prior
from discourse import REF, D, ROWS, SEEDS, special, GRU, Transformer

PEOPLE, TOPICS, S, UNKNOWN = 8, 8, 64, 140
VOCAB = prior.VOCAB + [f'<topic{i}>' for i in range(8)]
VOCAB += [f'<value{i}>' for i in range(12,64)] + ['<unknown>']
V = len(VOCAB)
MODELS = ['cellular','transformer','gru','one_topic']


def make(key):
    if key == 'transformer':
        return Transformer(V,24,heads=2,ff=78)
    if key == 'gru':
        return GRU(V,39,embed=33)
    if key in ('cellular','one_topic'):
        return Context(key=='cellular')
    raise ValueError(key)


class Context(nn.Module):
    def __init__(self, split):
        super().__init__()
        self.emb=nn.Embedding(V,D)
        self.cell=nn.Linear(2*D,D)
        self.attention=nn.Linear(D,2,bias=False)
        self.route=nn.Linear(D,8)
        self.head=nn.Linear(D,V)
        self.retain=nn.Parameter(torch.full((V,),-4.))
        self.topic=nn.Parameter(9.*torch.eye(8))
        self.split=split
        with torch.no_grad():
            self.emb.weight.normal_(std=2.2/D**.5)
            nn.init.orthogonal_(self.emb.weight[:32],gain=2.2)
            self.route.weight.copy_(self.emb.weight[12:20])
            self.route.bias.fill_(-4.)
            self.cell.weight.mul_(.2)
            self.cell.weight[:,D:].add_(torch.eye(D))
            self.retain[12:20]=4.

    def step(self,token,state=None,trace=False):
        b=len(token)
        raw=self.emb(token)
        init=raw.new_zeros(b,8)
        init[:,0]=1.
        if state is None:
            state=(torch.zeros_like(raw),torch.zeros_like(raw),raw.new_zeros(b,ROWS,S,D),
                   raw.new_zeros(b,2,D),raw.new_zeros(b,2,1),torch.zeros_like(raw),init)
        prev,first,cells,totals,mass,focus,topic=state
        x=torch.where((token==REF)[:,None],focus,raw)
        focus=focus+self.retain[token].sigmoid()[:,None]*(raw-focus)
        one=torch.tanh(self.cell(torch.cat((x,prev),-1)))
        two=torch.tanh(self.cell(torch.cat((one,first),-1)))
        key,value=(totals/(mass+1e-8)).unbind(1)
        g=self.route(key)
        prob=(topic@self.topic).softmax(-1)[:,:,None]
        writes=(prob*g.sigmoid()[:,None,:]).flatten(1)*(token==2)[:,None]
        reads=(prob*g.softmax(-1)[:,None,:]).flatten(1)*(token==3)[:,None]
        top=cells[:,0]+writes[...,None]*(value[:,None]-cells[:,0])
        cells=torch.cat((top[:,None],cells[:,:-1]),1)
        read=(reads[...,None]*cells[:,-1]).sum(1)
        scores=self.head(two)+F.linear(read,self.emb.weight)
        label=((token>=80)&(token<88))
        a=self.attention(x).exp()[...,None]*(~label)[:,None,None]
        stop=special(token)
        keep=~stop[:,None,None]
        topic=torch.where(stop[:,None],init,topic)
        if self.split:
            topic=torch.where(label[:,None],((token-80)[:,None]==torch.arange(8,device=x.device)).float(),topic)
        state=(x,one,cells,(totals+a*x[:,None])*keep,(mass+a)*keep,focus,topic)
        return (scores,state,writes,reads) if trace else (scores,state)

    def forward(self,tokens):
        x=self.emb(tokens)
        b,t=tokens.shape
        pos=torch.arange(t,device=x.device)
        gate=self.retain[tokens]
        log=F.logsigmoid(-gate).cumsum(-1)
        diff=F.pad(log[:,:-1],(1,0))[:,:,None]-log[:,None,:]
        survival=diff.masked_fill(pos[:,None]<=pos[None,:],-torch.inf).exp()
        before=survival@(gate.sigmoid()[:,:,None]*x)
        x=torch.where((tokens==REF)[:,:,None],before,x)
        h=x
        for _ in range(2):
            h=torch.tanh(self.cell(torch.cat((h,F.pad(h[:,:-1],(0,0,1,0))),-1)))
        stop=special(tokens)
        label=(tokens>=80)&(tokens<88)
        group=stop.int().cumsum(-1,dtype=torch.int32)
        valid=((group-stop.int())[:,:,None]==group[:,None,:]) & ~(stop|label)[:,None,:]
        valid=valid & (pos[:,None]>pos[None,:])
        def pool(a):
            weights=a[:,None,:]*valid
            return (weights@x)/(weights.sum(-1,keepdim=True)+1e-8)
        key,value=map(pool,self.attention(x).exp().unbind(-1))
        g=self.route(key)
        # Most recent topic marker before this position, or topic zero
        # when a sentence boundary intervened. Old prompts have no marker.
        index=torch.where(stop|label,pos+1,0).cummax(1).values
        tags=F.pad(torch.where(label,tokens-80,0),(1,0))
        topics=tags.gather(1,F.pad(index[:,:-1],(1,0)))
        if not self.split:
            topics=torch.zeros_like(topics)
        prob=self.topic[topics].softmax(-1)[...,None]
        w=(prob*g.sigmoid()[:,:,None,:]).flatten(2)*(tokens==2)[...,None]
        # Restrict the memory scan to columns of time containing a question.
        # Each write survives all later gates up to four steps before the read.
        ask=(tokens==3).any(0).nonzero().flatten()
        q=(prob[:,ask]*g[:,ask].softmax(-1)[:,:,None,:]).flatten(2)*(tokens[:,ask]==3)[...,None]
        log=torch.log1p(-w.clamp(max=1.-1e-7)).cumsum(1)
        end=F.pad(log,(0,0,ROWS-1,0))[:,ask]
        decay=end[:,:,None,:]-log[:,None,:,:]
        legal=ask[:,None]-pos[None,:]>=ROWS-1
        alive=decay.masked_fill(~legal[None,:,:,None],-torch.inf).exp()
        scores=(alive*w[:,None,:,:]*q[:,:,None,:]).sum(-1)
        extra=F.linear(scores@value,self.emb.weight)
        return self.head(h).index_add(1,ask,extra)


def batch(rng,size,kind=None,delay=0,pronouns=True,fields=3):
    """All groups share one history per row. The target alone varies."""
    if kind is None:
        mix=rng.integers(10)
        if mix<2:
            return prior.batch(rng,size)[0]
        pronouns=bool(rng.integers(2))
        fields=int(rng.integers(2,5))
        kind='mix'
    def perm(n):
        return rng.random((size,n)).argsort(1)
    row=np.arange(size)
    def col(x):
        return np.broadcast_to(x,(size,))
    people=perm(8)[:,:4]+12
    topics=perm(8)[:,:fields]+80
    # Normally 4 people x 3 attributes, with one missing person/topic.
    # Keep aliases independent of the order of mention and of topic.
    vals=perm(64)
    vals=np.where(vals<12,vals+20,vals+76)
    pid=np.repeat(people,fields,axis=1)
    tag=np.tile(topics,(1,4))
    n=4*fields-1
    order=perm(n)
    history=[col(0)]
    def fact(person,topic,value):
        history.extend([col(person),col(topic),col(value),col(2)])
    for idx in order.T:
        fact(pid[row,idx],tag[row,idx],vals[row,idx])
    # Repeat a true fact before changing a different topic of that person.
    for p in (0,1):
        i=p*fields
        history.append(col(1))
        fact(pid[:,i+1],tag[:,i+1],vals[:,i+1])
        fact(REF if pronouns else pid[:,i],tag[:,i],vals[:,n+p])
    # Exclude all four scored pairs and the missing one from distractions.
    for _ in range(delay):
        i=rng.integers(n-4,size=size)
        for skip in (0,1,fields,2*fields):
            i+=i>=skip
        fact(pid[row,i],tag[row,i],vals[row,rng.integers(64,size=size)])
    choice=rng.integers(5,size=size) if kind=='mix' else col(
        {'changed':0,'sibling':1,'second':2,'neighbour':3,'missing':4}[kind])
    idx=np.array([0,1,fields,2*fields,n])[choice]
    value=np.array([n,1,n+1,2*fields,n])[choice]
    answer=np.where(choice==4,UNKNOWN,vals[row,value])
    if pronouns:
        history.extend([col(1),col(4),col(5),pid[row,idx],topics[:,1],col(3)])
    history.extend([col(1),col(4),col(5),col(REF) if pronouns else pid[row,idx],tag[row,idx],col(3),answer,col(2),col(11)])
    return np.stack(history,1)
