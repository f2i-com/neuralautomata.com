"""Row-wise symmetric deployment export. Scales are stored as little-endian float32."""
import numpy as np
import argparse,struct
from .train import load_pt
from .schema import *
def pack(state,size,precision,dest):
    d,f=SIZE[size]
    meta=dict(format='reading-2.0',size=size,d=d,f=f,precision=precision,rel=REL,act=ACT,refs=REF,
              tensors=[],vocab=read(RUN/'vocab.json'))
    blocks=[]
    for name,t in state.items():
        v=t.detach().cpu().float().numpy()
        bits=32 if v.ndim==1 or precision=='fp32' else int(precision[3:])
        if bits==32:
            b=v.astype('<f4').tobytes()
        else:
            lim=(1<<(bits-1))-1
            scales=np.maximum(np.abs(v).max(1),1e-9)/lim
            q=np.rint(v/scales[:,None]).clip(-lim,lim).astype('i1').ravel()
            payload=q if bits==8 else ((q[::2]&15)|((q[1::2]&15)<<4)).astype('u1')
            b=scales.astype('<f4').tobytes()+payload.tobytes()
        blocks.append(b)
        meta['tensors'].append([name,list(v.shape),bits,len(b)])
    h=json.dumps(meta,separators=(',',':'),ensure_ascii=False).encode()
    h+=b' '*(-len(h)%4)
    dest.parent.mkdir(parents=True,exist_ok=True)
    with dest.open('wb') as fo:
        fo.write(struct.pack('<I',len(h)));fo.write(h)
        for b in blocks:fo.write(b)
    return dict(bytes=dest.stat().st_size,sha=sha(dest),precision=precision,metadata_bytes=len(h)+4)
def unpack(path):
    import torch
    with path.open('rb') as f:
        meta=json.loads(f.read(struct.unpack('<I',f.read(4))[0]))
        state={}
        for name,shape,bits,n in meta['tensors']:
            b=f.read(n)
            if bits==32:v=np.frombuffer(b,'<f4').copy().reshape(shape)
            else:
                scales=np.frombuffer(b,'<f4',shape[0])
                a=np.frombuffer(b,'i1',offset=shape[0]*4)
                if bits==4:a=np.stack([a<<4>>4,a>>4],1)
                v=a.reshape(shape)*scales[:,None]
            state[name]=torch.from_numpy(v)
        assert not f.read(1)
    return state
def export(folder,size,precs):
    weights=load_pt(folder/'final.pt')
    report={k:pack(weights,size,k,folder/(k+'.bin')) for k in precs}
    write(folder/'exports.json',report)
    return report
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--precision',nargs='+',default=['fp32','int8','int4'])
    p.add_argument('--all-sizes',action='store_true');p.add_argument('--pilot',action='store_true')
    a=p.parse_args()
    for size in (['10m'] if a.pilot else SIZE):
        folder=RUN/('pilot' if a.pilot else 'main')/(size+'-11')
        print(size,export(folder,size,a.precision))
