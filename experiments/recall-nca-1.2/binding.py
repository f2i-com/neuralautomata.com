"""Local dual-grid sequence model. Each copy handles one bit of each name."""
from pathlib import Path
import json
import torch
from torch import nn
from corner import Corner, Config, WORDS, COLOURS

# Each matching excludes three undirected edges. The five together cover K6.
FOLDS = (((0,1),(2,3),(4,5)), ((0,2),(1,4),(3,5)), ((0,3),(1,5),(2,4)),
         ((0,4),(1,3),(2,5)), ((0,5),(1,2),(3,4)))
IRREGULAR = ('00110011','10010011','11010001','00010111','10101100','00101011')
UNIQUE = ('00100010','10001001','00110100','00001111','01111010','10110111')
MODELS = ('baseline','dense','shared','varied','unique')


def walsh(width=8):
    """Non-constant rows, equal weight, pairwise Hamming distance width/2."""
    assert width >= 2 and width & (width-1) == 0
    return torch.tensor([[(i & j).bit_count() % 2 for j in range(width)]
                         for i in range(1,width)])


def codes(kind):
    if kind in ('varied','unique'):
        rows = IRREGULAR if kind == 'varied' else UNIQUE
        return torch.tensor([list(map(int,s)) for s in rows])
    return walsh()[:6]


def data(fold, test):
    rows, labels = [], []
    for a in range(6):
        for b in range(6):
            if a == b or ((min(a,b),max(a,b)) in FOLDS[fold]) != test:
                continue
            for c in range(4):
                for d in range(4):
                    for q,y in ((a,c),(b,d)):
                        rows.append([a,10,c+6,b,10,d+6,q,10])
                        labels.append(y)
    return torch.tensor(rows), torch.tensor(labels)


class DenseCode(nn.Module):
    """Keep the input codebook fixed but allow all dimensions to mix."""
    def __init__(self, embedding):
        super().__init__()
        self.register_buffer("names",codes("dense").float()*2-1)
        self.rest = nn.Parameter(embedding.weight[6:].detach().clone())

    @property
    def weight(self):
        return torch.cat((self.names,self.rest))

    def forward(self,x):
        return nn.functional.embedding(x,self.weight)


def table(book):
    """Every column carries one binary name feature and the five common words."""
    return torch.cat((book,torch.arange(2,7,device=book.device)[:,None].expand(-1,book.shape[1])))


class Binding(nn.Module):
    def __init__(self, kind):
        super().__init__()
        if kind not in MODELS:
            raise ValueError(kind)
        self.kind = kind
        self.core = Corner(Config(width=19,rules=1,dual=True))
        self.shared = kind in ('shared','varied','unique')
        if kind == 'dense':
            self.core.embedding = DenseCode(self.core.embedding)
        elif self.shared:
            w = self.core.embedding.weight.detach()
            self.core.embedding = nn.Embedding.from_pretrained(torch.cat((w[:2],w[6:])),freeze=False)
            self.register_buffer('alphabet',table(codes(kind)))

    def forward(self,x,*,alphabet=None, per_bit=False, **kwargs):
        if not self.shared:
            if alphabet is not None or per_bit:
                raise ValueError("Bit intervention needs a shared model.")
            return self.core(x,**kwargs)
        mapping = self.alphabet if alphabet is None else alphabet
        # Transform words independently. Neither positions nor query roles enter here.
        lanes = mapping[x].transpose(1,2)
        z = self.core(lanes.flatten(0,1),**kwargs).view(len(x),lanes.size(1),4)
        return z if per_bit else z.mean(1)


def load_model(checkpoint_path):
    path = Path(checkpoint_path)
    info = json.loads(path.with_suffix('.json').read_text())
    model = Binding(info['model'])
    state = torch.load(path,map_location='cpu',weights_only=True)
    model.load_state_dict(state)
    return model.eval()
