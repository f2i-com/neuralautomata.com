"""Pin model and training inputs before opening the independent wording panel."""
import json,sys
from lnca.io import ROOT,write,digest

def verify(initialize=False):
    paths=['eval/protocol.json','fixtures/blind.json','lnca/*.py','weights/*.*','configs/*.json',
           'train_*.py','export.py','viewer/engine.js','viewer/weights.js','viewer/cells.js',
           'results/training-*.json','results/cell-training.json']
    actual={p.relative_to(ROOT).as_posix():digest(p) for s in paths for p in sorted(ROOT.glob(s))}
    protocol=json.loads((ROOT/'eval/protocol.json').read_bytes())
    if actual['fixtures/blind.json']!=protocol['blind_sha256']:raise ValueError('Blind panel changed')
    for kind in protocol['primary']+protocol['diagnostic']:
        for seed in protocol['streams']:
            rec=json.loads((ROOT/f'results/training-{kind}-{seed}.json').read_bytes())
            assert rec['sha']==actual[f'weights/{kind}-{seed}.npz']
            assert sum(rec['training_by_depth'])==rec['batch']*rec['steps']
    path=ROOT/'freeze.json'
    if initialize and not path.exists():write(path,actual)
    expected=json.loads(path.read_bytes())
    changed=[p for p in expected.keys()|actual.keys() if expected.get(p)!=actual.get(p)]
    if changed:raise ValueError('Freeze mismatch: '+str(changed))
    print('Verified',len(actual),'frozen inputs',digest(path))
    return protocol

if __name__=='__main__':verify('--initialize' in sys.argv)
