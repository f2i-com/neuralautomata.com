"""Recall 2. Online causal cell and a vectorised training equivalent."""
from pathlib import Path
import sys
import torch
from torch import nn
from torch.nn import functional as F
from dialogues import VOCAB

sys.path.append(str(Path(__file__).resolve().parents[1]/'recall'))
from baselines import GRU, Transformer
from cellular import Cellular as OriginalCellular

V, D, S, ROWS = len(VOCAB), 48, 16, 5
SEEDS = [71, 83, 97]
MODELS = ['cellular', 'transformer', 'gru', 'uniform', 'window']


def make(key):
    if key in ('cellular','uniform'):
        return Cellular(uniform=key=='uniform')
    if key=='transformer':
        return Transformer(V,24,heads=2,ff=49)
    if key=='gru':
        return GRU(V,34,embed=37)
    if key=='window':
        return Window()
    raise ValueError(key)


class Window(OriginalCellular):
    """Recall 1 recurrence, with expanded embedding and language head."""
    def __init__(self):
        nn.Module.__init__(self)
        self.emb=nn.Embedding(V,D)
        self.cell=nn.Linear(2*D,D)
        self.route=nn.Linear(D,2*S+1)
        self.head=nn.Linear(D,V)
        with torch.no_grad():
            self.emb.weight.normal_(std=2.2/D**.5)
            nn.init.orthogonal_(self.emb.weight[:32],gain=2.2)
            self.route.bias[:S].fill_(-3.5)
            self.cell.weight.mul_(.2)
            self.cell.weight[:,D:].add_(torch.eye(D))
            self.route.weight[:S].copy_(self.emb.weight[:S]+self.emb.weight[S:2*S])
            self.route.weight[S:2*S].copy_(self.route.weight[:S])


def special(ids):
    return (ids <= 3) | (ids == 11)


class Cellular(nn.Module):
    def __init__(self, uniform=False):
        super().__init__()
        self.emb = nn.Embedding(V,D)
        self.cell = nn.Linear(2*D,D)
        self.attention = None if uniform else nn.Linear(D,2,bias=False)
        self.route = nn.Linear(D,S)
        self.head = nn.Linear(D,V)
        with torch.no_grad():
            # Keep the first 32 tokens orthogonal as in Recall 1. Other
            # vocabulary entries start isotropic at the same scale.
            self.emb.weight.normal_(std=2.2/D**.5)
            nn.init.orthogonal_(self.emb.weight[:32],gain=2.2)
            self.route.weight.copy_(self.emb.weight[:S]+self.emb.weight[S:2*S])
            self.route.bias.fill_(-4.)
            self.cell.weight.mul_(.2)
            self.cell.weight[:,D:].add_(torch.eye(D))

    def step(self, token, state=None, trace=False):
        x=self.emb(token)
        if state is None:
            state=(torch.zeros_like(x),torch.zeros_like(x),x.new_zeros(len(x),ROWS,S,D),
                   x.new_zeros(len(x),2,D),x.new_zeros(len(x),2,1))
        prev,first,cells,totals,mass=state
        one=torch.tanh(self.cell(torch.cat((x,prev),-1)))
        two=torch.tanh(self.cell(torch.cat((one,first),-1)))
        # Word evidence is carried only until the end of this utterance.
        key,value=(totals/(mass+1e-8)).unbind(1)
        g=self.route(key)
        writes=g.sigmoid()*(token==2)[:,None]
        reads=g.softmax(-1)*(token==3)[:,None]
        top=cells[:,0]+writes[...,None]*(value[:,None]-cells[:,0])
        cells=torch.cat((top[:,None],cells[:,:-1]),1)
        read=(reads[...,None]*cells[:,-1]).sum(1)
        scores=self.head(two)+F.linear(read,self.emb.weight)
        a=(self.attention(x).exp() if self.attention else x.new_ones(len(x),2))[...,None]
        keep=~special(token)[:,None,None]
        state=(x,one,cells,(totals+a*x[:,None])*keep,(mass+a)*keep)
        return (scores,state,writes,reads) if trace else (scores,state)

    def forward(self,tokens):
        x=self.emb(tokens)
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
