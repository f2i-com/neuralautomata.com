"""Re-use the 1.4 votes and memory with updated language heads."""
import base64,json
import torch,numpy as np
from policy14 import Reader14
from roles15 import load_head
from lnca.io import ROOT

ROLE='context-11'
GATE='pair-11'
CUTOFF=.5

class Reader15(Reader14):
    def __init__(self,role=ROLE,gate=GATE,threshold=CUTOFF,features=None):
        super().__init__(features=features,threshold=threshold)
        if role!='baseline':self.tagger.model=load_head(role)
        if gate!='baseline':
            with np.load(ROOT/f'weights/{gate}.npz',allow_pickle=False) as f:
                self.support.load_state_dict({k:torch.from_numpy(f[k]) for k in f})

def export():
    head=dict(role=ROLE,gate=GATE,cutoff=CUTOFF)
    for k,name in [('roles',ROLE),('support',GATE)]:
        with np.load(ROOT/f'weights/{name}.npz',allow_pickle=False) as f:
            head[k]={key:base64.b64encode(f[key].astype('<f4').tobytes()).decode() for key in f}
    return ('window.HEADS15='+json.dumps(head,separators=(',',':'))+';\n').encode()

if __name__=='__main__':(ROOT/'viewer/heads15.js').write_bytes(export())
