"""Extract temporal scope independently of address order. Only copy a year after selection."""
import base64,json
import numpy as np
import torch
from lnca.io import ROOT
from reader16 import Reader16
from train17 import selector,NUMBER,DATE,WINDOW

ROLE='context17-11'
GATE='scope-11'
SELECT='selector-11'
CUTOFF=.5

class Reader17(Reader16):
    def __init__(self,role=ROLE,gate=GATE,time=SELECT,threshold=CUTOFF,features=None):
        super().__init__(role,gate,threshold,features)
        self.selector=selector(time)

    def inputs(self,x,records):
        meta=[dict(year=None,numbers=[],ambiguous=False) for _ in records]
        found=[(i,j) for i,(_,keys,_) in enumerate(records) for j,key in enumerate(keys) if key.isdecimal()]
        if not found:return x,x[:,:,:448],meta
        i,j=map(list,zip(*found))
        x=x.clone()
        x[i,j,:448]=torch.from_numpy(NUMBER)
        gate=x[:,:,:448].clone()
        padded=torch.nn.functional.pad(gate,(0,0,4,4))
        window=torch.stack([padded[i,[4+col+k for col in j]] for k in WINDOW],1)
        scores=self.selector(window).double().sigmoid().numpy()
        for (a,b),score in zip(found,scores,strict=True):
            word=records[a][0][b]
            t=meta[a]
            use=bool(score>=.5)
            t['numbers'].append(dict(index=b,word=word,kind='year' if use else 'identifier',score=float(score)))
            if use:
                gate[a,b]=torch.from_numpy(DATE)
                if t['year'] is not None or len(word)!=4 or not word.isascii() or int(word)<1000:t['ambiguous']=True
                else:t['year']=int(word)
        return x,gate,meta

def export():
    head=dict(role=ROLE,gate=GATE,time=SELECT,cutoff=CUTOFF,number=float(NUMBER[0]),window=WINDOW)
    for k,name in [('roles',ROLE),('support',GATE),('selector',SELECT)]:
        with np.load(ROOT/f'weights/{name}.npz',allow_pickle=False) as f:
            head[k]={key:base64.b64encode(f[key].astype('<f4').tobytes()).decode() for key in f}
    return ('window.HEADS17='+json.dumps(head,separators=(',',':'))+';\n').encode()

if __name__=='__main__':(ROOT/'viewer/heads17.js').write_bytes(export())
