"""Retain the portable 1.0 model and append only the adapted upper blocks."""
import numpy as np,json,base64,argparse
from lnca.tokens import ROOT

def export(kind='extended',seed=11):
    target=ROOT/'viewer/weights.js'
    base=target.read_bytes().splitlines()[0]
    path=ROOT/f'weights/{kind}-{seed}.npz'
    with np.load(path,allow_pickle=False) as weights:
        raw={k:base64.b64encode(weights[k].astype('<f4').tobytes()).decode() for k in weights}
    wrapper=dict(id=path.stem,weights=raw)
    target.write_bytes(base+b'\nwindow.ADAPT='+json.dumps(wrapper,separators=(',',':')).encode()+b';\n')
    print('Browser model',path.stem,target.stat().st_size)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--kind',default='extended')
    p.add_argument('--seed',type=int,default=11)
    args=p.parse_args()
    export(args.kind,args.seed)
