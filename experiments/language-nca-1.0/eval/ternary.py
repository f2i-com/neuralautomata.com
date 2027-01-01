"""Post-training 2-bit packing experiment. Unpack to FP32 before inference."""
from pathlib import Path
import argparse,torch,numpy as np,time,os
from lnca.train import ROOT,report,digest
from lnca.runtime import load,Reader,parse_action,parse_query,exact
from .worlds import worlds

def pack(m,path):
    arrays={}
    for k,t in m.state_dict().items():
        w=t.detach().cpu().numpy()
        if k.startswith('blocks.') and t.ndim==2:
            # Symmetric, per-output-row ternary. Store 4 signed codes in a byte.
            threshold=.7*np.abs(w).mean(1,keepdims=True)
            mask=np.abs(w)>threshold
            scales=(np.abs(w)*mask).sum(1)/np.maximum(1,mask.sum(1))
            q=(np.sign(w)*mask+1).astype('uint8').reshape(-1,4)
            arrays[k]=(q[:,0]|(q[:,1]<<2)|(q[:,2]<<4)|(q[:,3]<<6))
            arrays[k+'.scales']=scales.astype('float32')
        else:arrays[k]=w
    np.savez(path,**arrays)
def unpack(m,path):
    state={}
    with np.load(path,allow_pickle=False) as data:
        for k,t in m.state_dict().items():
            x=data[k]
            if k+'.scales' in data:
                codes=np.stack([(x>>j)&3 for j in (0,2,4,6)],1)
                if (codes==3).any():raise ValueError('Invalid ternary code')
                x=(codes.reshape(t.shape).astype('float32')-1)*data[k+'.scales'][:,None]
            state[k]=torch.from_numpy(x)
    m.load_state_dict(state)

def bench(m):
    reader=Reader(m)
    rows=[w for w in worlds('validation') if w['variant'] in ('original','edited')]
    records=[w['q'] for w in rows]
    reader.interpret(records[:4])
    before=time.perf_counter()
    outputs=[a for i in range(0,len(rows),32) for a in reader.interpret(records[i:i+32])]
    elapsed=time.perf_counter()-before
    plans=[parse_query(a) for a in outputs]
    return dict(questions=len(rows),cpu_seconds=elapsed,plans=sum(p==w['plan'] for p,w in zip(plans,rows)),
                fp32_parameter_bytes=sum(t.numel()*t.element_size() for t in m.parameters()))

def measure(folder):
    torch.set_num_threads(2)
    model=load(folder)
    out=folder/'posttrain.npz'
    fp=bench(model)
    pack(model,out)
    start=time.perf_counter()
    unpack(model,out)
    latency=time.perf_counter()-start
    ternary=bench(model)
    metrics=dict(name=folder.name,method='FP32 runtime, row-wise 2-bit packed decoder linears',native=fp,
                 quantized=ternary,unpack_seconds=latency,checkpoint_bytes=(folder/'phase4.pt').stat().st_size,
                 packed_bytes=out.stat().st_size,packed_sha=digest(out),original_sha=digest(folder/'phase4.pt'))
    report(ROOT/'results'/(folder.name+'-ternary.json'),metrics)
    print(metrics,flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('run',nargs='+')
    for run in parser.parse_args().run:measure(ROOT/'runs'/run)
