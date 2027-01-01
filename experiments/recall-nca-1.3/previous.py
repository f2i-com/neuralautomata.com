"""1.2 unequal-code NCA with blank pulses and a larger input alphabet."""
from itertools import combinations
import torch
from torch import nn
from corner12 import Corner,Config

ORIGINAL = ('00100010','10001001','00110100','00001111','01111010','10110111')


def make_book():
    # Keep the six original codes. The next ten are held out entirely.
    names = list(ORIGINAL)
    for selected in combinations(range(8),4):
        bits=''.join('1' if i in selected else '0' for i in range(8))
        if bits not in names:
            names.append(bits)
        if len(names)==16:
            break
    return torch.tensor([list(map(int,s)) for s in names]+[[j]*8 for j in range(2,8)])


class Prior(nn.Module):
    def __init__(self):
        super().__init__()
        self.core=Corner(Config(width=19,rules=1,dual=True))
        w=self.core.embedding.weight.detach()
        vectors=torch.cat((w[:2],w[6:],w.new_zeros(1,8)))
        self.core.embedding=nn.Embedding.from_pretrained(vectors,freeze=False,padding_idx=7)
        self.register_buffer('alphabet',make_book())

    def forward(self,x,*,cut=False,wall=False,clear=False,erase=False,blanks=7):
        seq=self.alphabet[x].transpose(1,2).flatten(0,1)
        links=self.core.links
        if wall:
            links=links.clone()
            links[2::4,1::4]=0
        state=self.core.initial(len(seq))
        # A batch can contain uneven lengths. Keep initial state zero until
        # the first real word. Internal silent ticks still advance the rule.
        active=seq.ne(7).cumsum(1).gt(0)
        for i,tok in enumerate(list(seq.unbind(1))+[None]*blanks):
            if i==x.size(1)-2 and (clear or erase):
                k,m,s=state
                state=(k*0,m*0 if erase else m,s*0)
            state,_=self.core.step(state,tok,cut=cut,links=links)
            if tok is not None:
                state=tuple(v*active[:,i,None,None] for v in state)
        return self.core.read(state).reshape(len(x),8,4).mean(1)
