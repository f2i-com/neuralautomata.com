"""Small numerical tests of the estimator, separate from accuracy evaluation."""
from train66 import Grid,schedule
from large import trits
import torch,numpy as np
torch.set_num_threads(2)
w=torch.linspace(-2,2,512).reshape(4,128).requires_grad_(True)
s=torch.tensor([[.55],[.67],[.84],[1.]])
l=torch.tensor([[.12],[-.08],[0.],[-.01]],requires_grad=True)
gain=s*l.exp().detach()
q=(w.detach()/gain).round().clamp(-1,1)
assert set(q.flatten().tolist())=={-1.,0.,1.}
assert schedule(0)==0 and schedule(.6)==schedule(1)==1
assert all(schedule(i/100)<=schedule((i+1)/100) for i in range(100))
for mix in (0.,.5,1.):
    y=Grid.apply(w,s,l,mix)
    assert torch.allclose(y,w*(1-mix)+q*gain*mix,atol=1e-6)
    g=torch.linspace(1,2,512).view_as(w)
    dw,ds=torch.autograd.grad(y,(w,l),g)
    assert torch.equal(dw,g)
    expected=torch.zeros_like(s)
    for i in range(len(w)):
        for j in range(128):
            v=float(w.detach()[i,j]/gain[i])
            slope=float(q[i,j])- (v if abs(v)<1 else 0)
            expected[i]+=mix*float(g[i,j])*slope*gain[i]/128**.5
    assert torch.allclose(ds,expected,atol=3e-6)
assert torch.all(ds!=0)
raw=trits(q.numpy());assert raw.shape==(4,26)
out=np.array([[(int(byte)//(3**i))%3-1 for byte in group for i in range(5)][:128] for group in raw])
assert np.array_equal(q.numpy(),out)
print('Forward interpolation, ternary endpoint, latent STE, block scale derivatives, monotonic schedule and packed digits passed.')
