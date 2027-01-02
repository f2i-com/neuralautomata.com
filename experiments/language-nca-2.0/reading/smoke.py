"""Small CPU test of optimisation, interruption, model counts and serialisation."""
import torch,tempfile
from .train import *
from .export import pack,unpack
def smoke():
    torch.set_num_threads(4)
    counts={size:Reader(size).counts() for size in SIZE}
    model=init('5m',11,'cpu')
    data=tensors('train','cpu')
    sample=batch_at(data,torch.arange(6))
    opt=torch.optim.AdamW(model.parameters(),lr=.002)
    curve=[]
    for i in range(48):
        vals,hits=objectives(model,sample)
        loss=vals.sum()
        opt.zero_grad();loss.backward();opt.step()
        curve.append(float(loss.detach()))
    model.eval()
    with torch.no_grad():final,correct=objectives(model,sample)
    print('overfit',curve[0],curve[-1],correct.tolist(),flush=True)
    assert curve[-1]<.2*curve[0] and int(correct[:5].min())>=5
    with tempfile.TemporaryDirectory(dir=RUN) as d:
        a,b=Path(d)/'a',Path(d)/'b'
        run('5m',11,4,6,a,'cpu')
        run('5m',11,4,6,b,'cpu',stop=2)
        run('5m',11,4,6,b,'cpu',resume=True)
        x,y=load_pt(a/'final.pt'),load_pt(b/'final.pt')
        assert all(torch.equal(x[k],y[k]) for k in x)
        out=Path(d)/'model.bin'
        pack(x,'5m','fp32',out)
        z=unpack(out)
        assert all(torch.equal(x[k],z[k]) for k in x)
    write(RUN/'smoke.json',dict(counts=counts,initial=curve[0],final=curve[-1],scores=correct.tolist(),seed=11,resume_exact=True,export_exact=True))
if __name__=='__main__':smoke()
