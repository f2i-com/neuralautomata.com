import torch
from .tokens import Codec,I
from .model import Model,census

def smoke(device='cpu'):
    torch.manual_seed(11)
    torch.set_num_threads(3)
    print(list(census()))
    m=Model().to(device)
    c=Codec()
    reg={'Lance':'P1','Alice':'P2'}
    x=lambda a:torch.tensor([a],device=device)
    ids=x([I['SAY'],I['S0'],*c.text('Alice lives in Perth.',reg),I['ACT']])
    prefix=x([I['WRITE'],I['P2'],I['city'],I['Perth'],I['STOP']])
    logits=m.logits(m(ids)[:,-1])
    h=m(prefix)[:,-1]
    blank=m.step(None,h*0,4)
    assert torch.equal(blank[:,3,3],m.step(None,h,4)[:,3,3])
    state=m.step(None,h)
    old=state.detach().clone()
    query=x([I['READ'],I['P2'],I['city'],I['STOP']])
    y=m.step(state,m(query)[:,-1])
    assert torch.equal(state,old)
    out=m.logits(m(x([I['OBS']]),y[:,3,3])[:,-1])
    loss=torch.nn.functional.cross_entropy(out,x([I['Perth']])[0])+torch.nn.functional.cross_entropy(logits,prefix[:,0])
    loss.backward()
    assert m.inject.weight.grad.abs().sum()>0
    torch.optim.AdamW(m.parameters()).step()
    assert torch.equal(state.detach(),m.step(None,h.detach()).detach()) is False
    print('Synthetic CPU path, delayed read and gradient OK. Untrained loss',loss.item())
