"""Follow the city-dependent part of the write, without a read query or a second command."""
from itertools import product
import torch
import numpy as np
from lnca.io import ROOT,write
from lnca.tokens import SOURCE,PERSON,GROUPS
from lnca.planner import load_planner
from lnca.cells import Grid

def deltas(x):
    # 48 matched source and person combinations, four cities with Perth first.
    z=x.reshape(48,4,16,-1)
    diff=np.abs(z[:,1:]-z[:,:1]).max(axis=(0,1,3))
    return [float(diff[i]) for i in [0,1,2,3,7,11,15]]

def run():
    torch.set_num_threads(2)
    inputs=list(product(SOURCE,PERSON,GROUPS['city']))
    reader=load_planner()
    frames=[]
    reader.write([[('WRITE',s,p,'city',v)] for s,p,v in inputs],ticks=14,frames=frames)
    curves=[]
    for tick,x in enumerate(frames,1):
        def latched(s,p,v):
            g=Grid(ticks=tick)
            g.write(s,p,'city',v)
            return g.planes[s,p,'city']
        state=np.stack([latched(*q) for q in inputs])
        curves.append(dict(tick=tick,original=deltas(x.numpy()),latched=deltas(state)))
        print(tick,*[(k,r[0],r[-1]) for k,r in list(curves[-1].items())[1:]])
    assert all(c['latched'][-1]==0 for c in curves[:6])
    assert curves[6]['latched'][-1]>.5 and curves[-1]['latched']==curves[6]['latched']
    write(ROOT/'results/signal.json',dict(device='cpu',path=[0,1,2,3,7,11,15],curves=curves))

if __name__=='__main__':run()
