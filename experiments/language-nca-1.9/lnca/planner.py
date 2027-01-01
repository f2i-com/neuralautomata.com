"""Short-context decoder. A word can emit a slot, a field, a stop or a blank."""
import re
import torch
from .tokens import I,PERSON,FIELDS,ROOT
from .portable import portable
from .runtime import Reader
from .tasks import say

ALPHABET=['THEN',*PERSON,*FIELDS,'STOP']
IDS=[I[t] for t in ALPHABET]
EDGES=('trusts','follows','helps')
def units(c,text,reg):
    words=re.findall(r"[^\W_]+|[^\w\s]",text)
    if not words or len(words)>80 or any(len(w)>40 for w in words):
        raise ValueError('Expected a short, nonempty question')
    return words,[(I['BOS'],*c.text(w,reg),I['ACT']) for w in words]

def plan(out,registry):
    if out[-1:]!=['STOP'] or len(out)<3 or len(out)>8:return None
    if out[0] not in registry.values() or out[-2] not in FIELDS or not all(x in EDGES for x in out[1:-2]):return None
    return out[0],out[1:-1]

def load_planner(path=None,device='cpu'):
    reader,data=portable()
    model=reader.m
    if path:
        import numpy as np
        with np.load(path,allow_pickle=False) as saved:
            state={k:torch.from_numpy(saved[k]) for k in saved}
        assert set(state)=={k for k in model.state_dict() if tune(k)}
        model.load_state_dict(state,strict=False)
    return Reader(model.to(device),reader.c)

def tune(name):
    return name.startswith(('blocks.3.','blocks.4.','norm.'))

def predict_units(model,keys):
    device=next(model.parameters()).device
    longest=max(map(len,keys))
    rows=torch.tensor([list(k)+[0]*(longest-len(k)) for k in keys],device=device)
    z=model(rows)[torch.arange(len(keys),device=device),torch.tensor([len(k)-1 for k in keys],device=device)]
    return z @ model.emb.weight[IDS].T

class Planner:
    def __init__(self,r):
        self.r=r
        self.cache={}
    @torch.inference_mode()
    def infer(self,items):
        entries=[units(self.r.c,text,reg) for text,reg in items]
        keys=list(dict.fromkeys(k for _,row in entries for k in row if k not in self.cache))
        for i in range(0,len(keys),512):
            part=keys[i:i+512]
            predictions=predict_units(self.r.m,part).argmax(-1).cpu().tolist()
            self.cache.update({k:ALPHABET[j] for k,j in zip(part,predictions)})
        results=[]
        for (_,reg),(words,ks) in zip(items,entries):
            tags=[self.cache[k] for k in ks]
            out=[x for x in tags if x!='THEN']
            results.append((plan(out,reg),list(zip(words,tags))))
        return results

def global_plans(reader,items):
    from .runtime import parse_query
    result=[]
    for j in range(0,len(items),128):
        result.extend(parse_query(x) for x in reader.interpret([('S0',text,reg) for text,reg in items[j:j+128]]))
    return result
