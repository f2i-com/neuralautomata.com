"""Export the selected pooled head as plain FP32 arrays for the standalone lab."""
import base64,json
import numpy as np
from lnca.io import ROOT
from lnca.roles import LABELS

def render():
    path=ROOT/'weights/pooled-11.npz'
    with np.load(path,allow_pickle=False) as f:
        weights={k:base64.b64encode(f[k].astype('<f4').tobytes()).decode() for k in f}
    data=dict(id=path.stem,labels=LABELS,weights=weights)
    return b'window.PHRASING='+json.dumps(data,separators=(',',':')).encode()+b';\n'

if __name__=='__main__':(ROOT/'viewer/phrasing.js').write_bytes(render())
