"""Restore a trainable state consistent with every exported byte of 6.6."""
import argparse,sys,json
from pathlib import Path
import numpy as np
import torch
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'v66'))
import train66 as training
from corpus import dump,digest
BASE='22e3b50e9102d4e8b58751a43c892015244287de66e7167799f15507d430522b'

@torch.no_grad()
def recover(prior,out):
    original=ROOT.parent/'v66/recall.bin'
    assert digest(original)==BASE
    out.mkdir(exist_ok=False,parents=True)
    torch.set_num_threads(5)
    net=training.Wide()
    _,layers=training.start(net,'learned')
    # Earlier latent weights help estimate positions inside each quantization
    # bin. The bin, scale, embedding and norms all come from the frozen export.
    record=torch.load(prior/'state.pt',weights_only=True,map_location='cpu',mmap=True)
    assert record['pos']==2400 and record['recipe']==json.loads((ROOT.parent/'v66/writer.json').read_text())['recipe']
    net.load_state_dict(record['net'])
    modules=dict(net.named_modules())
    changed=0
    with original.open('rb') as f:
        def raw(n,t):return np.fromfile(f,dtype=t,count=n)
        for name,w in net.named_parameters():
            if name.endswith('.log_scale'):continue
            n=w.numel()
            if w.ndim==1:w.copy_(torch.from_numpy(raw(n,'<f4')))
            elif name=='token.weight':
                scales=raw(w.shape[0],'<f4')
                values=raw(n,'i1').reshape(w.shape)
                # The original CUDA exporter multiplies by the FP32 reciprocal
                # of 127. Recover an extremum mapping to that exact scale.
                v=scales[:,None]*values
                peak=scales/np.float32(1/127)
                v=np.where(np.abs(values)==127,np.sign(values)*peak[:,None],v)
                w.copy_(torch.from_numpy(v))
            else:
                m=modules[name.removesuffix('.weight')]
                scale=torch.from_numpy(raw(n//128,'<f4')).view(-1,1)
                packed=raw(n//128*26,'u1').reshape(-1,26)
                assert (packed<243).all() and (packed[:,-1]<27).all()
                q=np.stack([packed//(3**k)%3 for k in range(5)],axis=2).reshape(-1,130)
                levels=torch.from_numpy(q[:,:128].astype('i1')-1).float()
                z=w.view(-1,128)
                ratio=z/scale
                same=ratio.round().clamp(-1,1)==levels
                changed+=int((~same).sum())
                z.copy_(torch.where(same,z,levels*scale))
                m.scale.copy_(scale)
                m.log_scale.zero_()
        assert not f.read(1)
    training.save(net.state_dict(),out/'latent.pt')
    training.pack(net,layers,'learned')
    training.export(net.to('cuda:0'),out,dict(parameters=training.COUNT,experimental=True),'trit-128')
    assert digest(out/'recall.bin')==BASE
    info=dict(base=BASE,latent=digest(out/'latent.pt'),checkpoint=digest(prior/'state.pt'),
              source=digest(ROOT/'recover.py'),trainer=digest(ROOT.parent/'v66/train66.py'),
              changedDigits=changed,checkpointStep=record['pos'])
    dump(out/'verified.json',info)
    print('Verified',info)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('prior','out'):p.add_argument('--'+k,required=True,type=Path)
    recover(**vars(p.parse_args()))
