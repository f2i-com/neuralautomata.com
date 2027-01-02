"""The lab and CLI use the second classifier with the original 1.12 reference model."""
import json,base64
import numpy as np
import torch
from writer112 import Writer112,export as original_export,ROOT

class Conversation(Writer112):
    def __init__(self,seed=11,initial=None):
        super().__init__(seed,initial)
        with np.load(ROOT/f'routing/expanded-{seed}.npz',allow_pickle=False) as f:
            self.router.load_state_dict({k:torch.from_numpy(f[k]) for k in f})
        self.router.eval()

def export():
    head=json.loads(original_export().decode().split('=',1)[1].rstrip(';\n'))
    with np.load(ROOT/'routing/expanded-11.npz',allow_pickle=False) as f:
        head['route']={k:base64.b64encode(f[k].astype('<f4').tobytes()).decode() for k in f}
    return ('window.HEADS112='+json.dumps(head,separators=(',',':'))+';\n').encode()

if __name__=='__main__':(ROOT/'viewer/automatic/heads112.js').write_bytes(export())
