"""Recall 3. The neural focus vector is independent of the spelling table."""
import sys
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

sys.path.append(str(Path(__file__).resolve().parents[1]/'phrasing'))
import dialogues as d
import shared
from baselines import GRU, Transformer
from shared import D, S, ROWS, SEEDS, special

REF = len(d.VOCAB)
VOCAB = d.VOCAB + ['<ref>']
V = len(VOCAB)
MODELS = ['cellular','transformer','gru','no_focus']


def make(key):
    if key == 'pilot':
        return Context(True)
    if key == 'transformer':
        return Transformer(V,24,heads=2,ff=50)
    if key == 'gru':
        return GRU(V,34,embed=38)
    if key in ('cellular','no_focus'):
        return Context(key == 'cellular')
    raise ValueError(key)


class Context(shared.Cellular):
    def __init__(self, use_focus):
        super().__init__()
        # Same initialisation convention as Recall 2. All focus gates start
        # equal. No reference annotations, target names or auxiliary loss.
        self.emb = nn.Embedding(V,D)
        self.head = nn.Linear(D,V)
        with torch.no_grad():
            self.emb.weight.normal_(std=2.2/D**.5)
            nn.init.orthogonal_(self.emb.weight[:32],gain=2.2)
            self.route.weight.copy_(self.emb.weight[:S]+self.emb.weight[S:2*S])
        self.retain = nn.Parameter(torch.full((V,),-2.)) if use_focus else None

    def step(self, token, state=None, trace=False):
        raw=self.emb(token)
        if state is None:
            state=(torch.zeros_like(raw),torch.zeros_like(raw),raw.new_zeros(len(raw),ROWS,S,D),
                   raw.new_zeros(len(raw),2,D),raw.new_zeros(len(raw),2,1),torch.zeros_like(raw))
        prev,first,cells,totals,mass,focus=state
        x=raw
        if self.retain is not None:
            x=torch.where((token==REF)[:,None],focus,raw)
            focus=focus+self.retain[token].sigmoid()[:,None]*(raw-focus)
        one=torch.tanh(self.cell(torch.cat((x,prev),-1)))
        two=torch.tanh(self.cell(torch.cat((one,first),-1)))
        key,value=(totals/(mass+1e-8)).unbind(1)
        g=self.route(key)
        writes=g.sigmoid()*(token==2)[:,None]
        reads=g.softmax(-1)*(token==3)[:,None]
        top=cells[:,0]+writes[...,None]*(value[:,None]-cells[:,0])
        cells=torch.cat((top[:,None],cells[:,:-1]),1)
        read=(reads[...,None]*cells[:,-1]).sum(1)
        scores=self.head(two)+F.linear(read,self.emb.weight)
        a=self.attention(x).exp()[...,None]
        keep=~special(token)[:,None,None]
        state=(x,one,cells,(totals+a*x[:,None])*keep,(mass+a)*keep,focus)
        return (scores,state,writes,reads) if trace else (scores,state)

    def forward(self,tokens):
        x=self.emb(tokens)
        if self.retain is not None:
            # The contribution of word j at position i is its gate multiplied
            # by all intervening retention factors. Exclude i itself.
            gate=self.retain[tokens]
            log=F.logsigmoid(-gate).cumsum(-1)
            diff=F.pad(log[:,:-1],(1,0))[:,:,None]-log[:,None,:]
            pos=torch.arange(tokens.size(1),device=x.device)
            surviving=diff.masked_fill(pos[:,None]<=pos[None,:],-torch.inf).exp()
            before=surviving@(gate.sigmoid()[:,:,None]*x)
            x=torch.where((tokens==REF)[:,:,None],before,x)
        h=x
        for _ in range(2):
            h=torch.tanh(self.cell(torch.cat((h,F.pad(h[:,:-1],(0,0,1,0))),-1)))
        b,t=tokens.shape
        stop=special(tokens)
        position=torch.arange(t,device=x.device)
        # Causal segmented pooling. At a boundary, include only earlier
        # words since the preceding boundary. No names or colours marked.
        group=stop.int().cumsum(-1,dtype=torch.int32)
        valid=((group-stop.int())[:,:,None]==group[:,None,:]) & ~stop[:,None,:]
        valid=valid & (position[:,None]>position[None,:])
        a=self.attention(x).exp() if self.attention else x.new_ones(b,t,2)
        def pool(weights):
            weights=weights[:,None,:]*valid
            return (weights@x)/(weights.sum(-1,keepdim=True)+1e-8)
        key,value=map(pool,a.unbind(-1))
        g=self.route(key)
        write=(tokens==2)[...,None]
        w=g.sigmoid()*write
        q=g.softmax(-1)*(tokens==3)[...,None]
        # A value can be read only after four cell-to-cell shifts.
        log=(F.logsigmoid(-g)*write).transpose(1,2).cumsum(-1)
        end=F.pad(log,(ROWS-1,0))[:,:,:t]
        survives=end[:,:,:,None]-log[:,:,None,:]
        legal=position[:,None]-position[None,:]>=ROWS-1
        survives=survives.masked_fill(~legal,-torch.inf).exp()
        scores=(survives*w.transpose(1,2)[:,:,None,:]*q.transpose(1,2)[:,:,:,None]).sum(1)
        return self.head(h)+F.linear(scores@value,self.emb.weight)


def refer(z,kind):
    """Pair pronoun and explicit variants of the same two changes.
    Precede each change by a true restatement of that person's original
    value. No such restatements are added to the old wording benchmarks.
    """
    if kind=='plain':
        return z
    assert kind in ('named','write','read','chain','repeat','follow','follow_write')
    marks=np.flatnonzero(z[0]==d.VISIT)
    assert len(marks)==2
    start,end=marks
    initial=z[:,:start]
    labels=initial[(initial>=12)&(initial<20)].reshape(len(z),8)
    values=initial[(initial>=20)&(initial<32)].reshape(len(z),8)
    rows=np.arange(len(z))
    previous=values[rows[:,None],labels.argsort(1)]
    out=[z[:,:start+1]]
    def column(n):
        return np.full((len(z),1),n,dtype=np.int64)
    i=start+1
    # A fact may place its subject before or after the value.
    for j in np.flatnonzero(z[0,i:]==2)[:2]+i:
        change=z[:,i:j+1].copy()
        is_name=(change>=12)&(change<20)
        name=change[is_name].reshape(-1,1)
        first=previous[rows,name[:,0]-12,None]
        out.extend([name,column(7),first,column(2)])
        if kind in ('write','chain','repeat','follow_write'):
            change[is_name]=REF
        out.append(change)
        if kind=='repeat':
            out.append(change)
        i=j+1
    out.append(z[:,i:end])
    question=z[:,end:].copy()
    if kind in ('follow','follow_write'):
        # An unanswered named question selects a person, frequently someone
        # other than the last writer. The pronoun has to retrieve that value.
        ix=(question>=12)&(question<20)
        focus=question[ix].reshape(-1,1)
        out.extend([column(1),column(4),column(5),focus,column(6),column(3)])
        question[ix]=REF
    if kind in ('read','chain'):
        # Query the most recently changed person. No distractors here.
        assert i==end
        question[(question>=12)&(question<20)]=REF
        question[:,-3]=change[(change>=20)&(change<32)]
    return np.concatenate(out+[question],axis=1)


def batch(rng,size,updates=2,kind=None,delay=0,mode='train'):
    if kind=='pilot':
        kind=rng.choice(['plain','plain','write','read','chain','write'])
    if kind is None:
        kind=rng.choice(['plain','plain','write','read','chain','write','follow','follow_write','follow_write'])
    z,old=d.batch(rng,size,updates if kind=='plain' else 2,delay,mode)
    return refer(z,kind),old
