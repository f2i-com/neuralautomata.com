"""Recall NCA 1.3. Synchronous local updates on a 4 by 4 directed grid."""
from pathlib import Path
import json
import math
import torch
from torch import nn

NAMES = 'Will Bill Maya Tess Luca Noor Ava Kai Zara Hugo Iris Finn Rosa Theo Lina Jude'.split()
COLOURS = 'red blue green gold'.split()
LIKES, BLANK = 20,21
D, V, H = 16,8,16
VARIANTS = ('primary','additive','isolated','mixed','retention','rehearsal','clipped','sparse')


def codes(mixed=False):
    # Dense orthogonal directions. The six training names do not own private cells.
    if mixed:
        raw = torch.randn(D,D,generator=torch.Generator().manual_seed(51))
        return nn.functional.normalize(raw,dim=1)
    return torch.tensor([[1. if (i & j).bit_count()%2 == 0 else -1.
                          for j in range(D)] for i in range(D)]) / math.sqrt(D)


def edges():
    a = torch.zeros(16,16)
    for i in range(16):
        if i%4: a[i,i-1]=1.
        if i>=4: a[i,i-4]=1.
    return a/a.sum(1,keepdim=True).clamp_min(1)


def pulses(book):
    # Name direction plus six local features (a name, four colour words, likes).
    x = torch.zeros(22,D+6)
    x[:16,:D]=book
    x[:16,D]=1
    x[16:21,D+1:]=torch.eye(5)
    return x


class Grid(nn.Module):
    def __init__(self,kind='primary'):
        super().__init__()
        if kind not in VARIANTS:
            raise ValueError(kind)
        self.kind=kind
        self.register_buffer('vocab',pulses(codes(kind=='mixed')))
        a = edges()
        self.register_buffer('links',a,persistent=False)
        wall = a.clone()
        wall[2::4,1::4] = 0
        self.register_buffer('barrier',wall,persistent=False)
        self.register_buffer('source',torch.eye(16)[:,:1],persistent=False)
        self.controller = nn.Sequential(nn.Linear(6,H,bias=False),nn.Tanh(),nn.Linear(H,V+3,bias=False))
        self.readout = nn.Linear(V,4,bias=False)

    def initial(self,batch):
        z=self.vocab.new_zeros
        return z(batch,16,D),z(batch,16,D,V),z(batch,16,D+6)

    @staticmethod
    def project(bank,key):
        return (bank*key.unsqueeze(-1)).sum(-2)

    def read(self,state):
        k,m,_=state
        return self.readout(self.project(m[:,-1],k[:,-1]))

    def step(self,state,token,*,cut=False,wall=False,no_diffusion=False,book=None):
        k,m,s = state
        a = self.barrier if wall else self.links
        # All links use last tick's state. Only the input corner sees a word.
        incoming = torch.zeros_like(s) if cut else a @ s
        if token is not None:
            x = (self.vocab if book is None else book)[token]
            incoming = incoming+x[:,None]*self.source
        u,features = incoming.split((D,6),-1)
        # Empty ticks have no local write. Neighbours still exchange slow state.
        active=features.sum(-1,keepdim=True)
        control=self.controller(features)
        gates=control[...,:3]
        gates=nn.functional.hardsigmoid(gates) if self.kind in ('clipped','sparse') else gates.sigmoid()
        latch,write,remove=(active*gates).split(1,-1)
        value=control[...,3:].tanh()
        if not (cut or no_diffusion or self.kind=='isolated'):
            # Keep the input cell's own state, use a convex average elsewhere.
            neighbours=(a @ m.flatten(2)).view_as(m)
            m = m + .25*(1-self.source).unsqueeze(-1)*(neighbours-m)
        delta=write*value
        if self.kind!='additive':
            delta=delta-remove*self.project(m,k)
        m=m+k.unsqueeze(-1)*delta.unsqueeze(-2)
        k=k+latch*(u-k)
        return k,m,incoming

    def forward(self,x,*,cut=False,wall=False,clear=False,erase=False,blanks=7,
                no_diffusion=False,damage_reader=False,book=None,keep=None):
        state=self.initial(x.shape[0])
        for i,tok in enumerate(list(x.unbind(1))+[None]*blanks):
            if i==x.shape[1]-2:
                k,m,s=state
                if clear or erase:
                    k,s=torch.zeros_like(k),torch.zeros_like(s)
                if keep is not None:
                    k,s=k*keep,s*keep
                if erase:
                    m=torch.zeros_like(m)
                if damage_reader:
                    m=m.clone()
                    m[:,-1]=0
                state=k,m,s
            state=self.step(state,tok,cut=cut,wall=wall,no_diffusion=no_diffusion,book=book)
        return self.read(state)


def load_model(path):
    path=Path(path)
    kind=json.loads(path.with_suffix('.json').read_text())['model']
    if kind=='bits':
        from previous import Prior
        net=Prior()
    else:
        net=Grid(kind)
    net.load_state_dict(torch.load(path,weights_only=True,map_location='cpu'))
    return net.eval()
