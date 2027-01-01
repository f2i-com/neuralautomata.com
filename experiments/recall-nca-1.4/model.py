"""Recall NCA 1.4. One structured utterance travels one edge per tick."""
from pathlib import Path
import json
import torch
from torch import nn
import torch.nn.functional as F

NAMES = 'Will Bill Maya Tess Luca Noor Ava Kai Zara Hugo Iris Finn Rosa Theo Lina Jude'.split()
RELATIONS = ['likes','trusts','helps','follows']
VALUES = NAMES+['red','blue','green','gold','Unknown','Conflict']
ACTS = ['A says','B says','A retracts','B retracts','Maybe','Asks','Jokes','Chat']
VARIANTS = ('main','single','person','open','isolated','soft','free','softfree','answer')
DIM, OBJECTS = 64,20
EMPTY = [8,0,0,20]


def walsh(n):
    return torch.tensor([[1. if (i&j).bit_count()%2==0 else -1. for j in range(n)]
                         for i in range(n)])/(n**.5)


def addresses(person_only):
    p,r=walsh(16),walsh(4)
    if person_only:r=r[:1].expand(4,4)
    return torch.einsum('ni,rj->nrij',p,r).reshape(16,4,DIM)


def links(wall=False):
    a=torch.zeros(16,16)
    for i in range(16):
        if i>=4:a[i,i-4]=1
        if i%4:a[i,i-1]=1
    a/=a.sum(1,keepdim=True).clamp_min(1)
    if wall:a[2::4,1::4]=0
    return a


class Grid(nn.Module):
    def __init__(self,kind='main'):
        super().__init__()
        if kind not in VARIANTS: raise ValueError(kind)
        self.kind=kind
        self.register_buffer('keys',addresses(kind=='person'))
        self.register_buffer('objects',F.pad(torch.eye(20),(0,0,0,1)),persistent=False)
        self.register_buffer('edges',links(),persistent=False)
        self.register_buffer('wall',links(True),persistent=False)
        self.register_buffer('source',torch.eye(16)[:,:1],persistent=False)
        self.control=nn.Sequential(nn.Linear(8,16,bias=False),nn.Tanh(),nn.Linear(16,4,bias=False))
        # The same scorer handles each possible object. The other two classes
        # use a sum of learned features, invariant to permuting all object labels.
        self.features=nn.Sequential(nn.Linear(2,16,bias=False),nn.Tanh())
        self.object_head=nn.Linear(16,1)
        self.status_head=nn.Sequential(nn.Linear(16,16),nn.Tanh(),nn.Linear(16,2))

    def gates(self):
        features=torch.eye(8,device=self.keys.device)
        raw=self.control(features)
        g=raw.sigmoid() if self.kind in ('soft','softfree') else F.hardsigmoid(raw)
        if self.kind in ('free','softfree'):return g
        # Swap latent banks when the speaker changes. The two write and
        # removal strengths themselves are learned, including cross-talk.
        dual=g.unflatten(1,(2,2))
        swap=dual.flip(-1)
        neutral=.5*(dual+swap)
        report=.5*(dual[0]+swap[1])
        cancel=.5*(dual[2]+swap[3])
        no_source=self.kind=='single'
        other=report if no_source else report.flip(-1)
        other_cancel=cancel if no_source else cancel.flip(-1)
        aside=report if self.kind=='open' else None
        return torch.stack([report,other,cancel,other_cancel,
                            *[aside if aside is not None and i!=5 else neutral[i]
                              for i in range(4,8)]]).flatten(1)

    def encode(self,x):
        a,p,r,v=x.unbind(-1)
        key=self.keys[p,r]*(a!=8).unsqueeze(-1)
        gates=F.pad(self.gates(),(0,0,0,1))[a]
        return torch.cat((key,self.objects[v],gates),-1)

    def initial(self,batch):
        return self.keys.new_zeros(batch,16,DIM,2*OBJECTS),self.keys.new_zeros(batch,16,DIM+OBJECTS+4)

    def update(self,prior,msg):
        k,v,g=msg.split((DIM,OBJECTS,4),-1)
        prior=prior.unflatten(-1,(2,OBJECTS))
        prediction=(prior*k[...,None,None]).sum(-3)
        residual=g[...,:2,None]*v[...,None,:]-g[...,2:,None]*prediction
        return (prior+k[...,None,None]*residual.unsqueeze(-3)).flatten(-2)

    def step(self,state,injection=None,*,cut=False,wall=False,no_mix=False):
        memory,signal=state
        a=self.wall if wall else self.edges
        arriving=signal*0 if cut else a@signal
        if injection is not None:
            arriving=arriving+self.source*injection[:,None]
        if not (cut or no_mix or self.kind=='isolated'):
            north_west=(a@memory.flatten(2)).view_as(memory)
            memory=memory+.20*(1-self.source).unsqueeze(-1)*(north_west-memory)
        return self.update(memory,arriving),arriving

    def read(self,memory,key,expose=False):
        z=(memory*key.unsqueeze(-1)).sum(-2)
        z=z.unflatten(-1,(2,OBJECTS)).transpose(-1,-2)
        h=self.features(z)
        logits=torch.cat((self.object_head(h).squeeze(-1),self.status_head(h.sum(-2))),-1)
        return (logits,z.transpose(1,2)) if expose else logits

    def output(self,state,expose=False):
        m,s=state
        return self.read(m[:,-1],s[:,-1,:DIM],expose)

    def forward(self,x,*,cut=False,wall=False,erase=False,blanks=6,no_mix=False,damage=False,expose=False):
        state=self.initial(len(x))
        for t,pulse in enumerate(self.encode(x).unbind(1)):
            if t==x.size(1)-1:
                if erase: state=self.initial(len(x))
                if damage:
                    m,s=state
                    m=m.clone()
                    m[:,-1]=0
                    state=m,s
            state=self.step(state,pulse,cut=cut,wall=wall,no_mix=no_mix)
        for _ in range(blanks):
            state=self.step(state,cut=cut,wall=wall,no_mix=no_mix)
        return self.output(state,expose)

    def diagonal(self,x):
        """Verification only. An intact grid has identical cells on each diagonal.
        Evaluate the causal cone in order of utterance, then increasing distance.
        The previous tick's upstream state then has the current utterance index.
        """
        state=x.new_zeros((len(x),7,DIM,40),dtype=self.keys.dtype)
        for pulse in self.encode(x).unbind(1):
            out=[]
            for d,old in enumerate(state.unbind(1)):
                if d and self.kind!='isolated':
                    old=old+.20*(out[-1]-old)
                out.append(self.update(old,pulse))
            state=torch.stack(out,1)
        return self.read(state[:,-1],pulse[:,:DIM])


def load_model(path):
    path=Path(path)
    meta=json.loads(path.with_suffix('.json').read_text())
    kind=meta['model']
    if 'expanded' not in meta['options']:
        kind={'main':'free','soft':'softfree'}[kind]
    net=Grid(kind)
    net.load_state_dict(torch.load(path,weights_only=True,map_location='cpu'))
    return net.eval()
