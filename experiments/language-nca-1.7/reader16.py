"""Question reader with a learned gate over local context and normalised numbers."""
import base64,json
import numpy as np
import torch
from lnca.io import ROOT
from reader15 import Reader15
from roles15 import load_head
from gate16 import NUMBER,load

ROLE='context16-11'
GATE='masked-11'
CUTOFF=.5

class Reader16(Reader15):
    def __init__(self,role=ROLE,gate=GATE,threshold=CUTOFF,features=None):
        super().__init__(features=features,threshold=threshold)
        if role!='parent':self.tagger.model=load_head(role)
        if gate!='parent':self.support=load(gate)
        self.normalise=gate.startswith('masked-')

    def gate_input(self,x,records):
        signals=x[:,:,:448]
        if not self.normalise:return signals
        digits=[(i,j) for i,(_,keys,_) in enumerate(records) for j,key in enumerate(keys) if key.isdecimal()]
        if not digits:return signals
        signals=signals.clone()
        i,j=zip(*digits)
        signals[list(i),list(j)]=torch.from_numpy(NUMBER)
        return signals

def export():
    head=dict(role=ROLE,gate=GATE,cutoff=CUTOFF,number=float(NUMBER[0]))
    for k,name in [('roles',ROLE),('support',GATE)]:
        with np.load(ROOT/f'weights/{name}.npz',allow_pickle=False) as f:
            head[k]={key:base64.b64encode(f[key].astype('<f4').tobytes()).decode() for key in f}
    return ('window.HEADS16='+json.dumps(head,separators=(',',':'))+';\n').encode()

if __name__=='__main__':(ROOT/'viewer/heads16.js').write_bytes(export())
