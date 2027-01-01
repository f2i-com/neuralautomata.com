"""Export authentic controller and reader weights from the five frozen 1.4 main checkpoints."""
import argparse,hashlib,json
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parent
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

if __name__=='__main__':
    import torch
    ap=argparse.ArgumentParser()
    ap.add_argument('--source',type=Path,default=ROOT.parents[1]/'recall-nca-1.4')
    ap.add_argument('--write',action='store_true')
    opts=ap.parse_args()
    data={'revision':'ee8199fa2795a7047c01a5dff737f69f06783446','checkpoints':[]}
    arrays={}
    for seed in range(1,6):
        file=opts.source/f'runs/main/seed-{seed}.pt'
        states=torch.load(file,map_location='cpu',weights_only=True)
        assert set(states)=={'keys','control.0.weight','control.2.weight','features.0.weight',
                            'object_head.weight','object_head.bias','status_head.0.weight',
                            'status_head.0.bias','status_head.2.weight','status_head.2.bias'}
        for k,v in states.items():arrays[f'{seed}.{k}']=v.numpy()
        data['checkpoints'].append({'seed':seed,'sha256':sha(file)})
    target=ROOT/'weights.npz'
    if opts.write:
        np.savez_compressed(target,**arrays)
        (ROOT/'provenance.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf8')
    saved=np.load(target,allow_pickle=False)
    assert set(saved.files)==set(arrays)
    assert all(np.array_equal(v,saved[k]) for k,v in arrays.items())
    assert json.loads((ROOT/'provenance.json').read_text())==data
    print('Verified 5 frozen 1.4 checkpoints against the saved tensors.')
