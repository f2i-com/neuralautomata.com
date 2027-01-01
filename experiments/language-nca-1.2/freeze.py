"""Pin all model inputs and the two sealed panels before scoring."""
import sys,json
from lnca.io import ROOT,digest,write

def verify(initialize=False):
    cfg=json.loads((ROOT/'protocol.json').read_bytes())
    for name in ['fresh','unsupported']:
        assert cfg[name]==digest(ROOT/f'fixtures/{name}.json')
    for arm in cfg['arms']:
        for seed in cfg['seeds']:
            meta=json.loads((ROOT/f'results/fit-{arm}-{seed}.json').read_bytes())
            assert meta['sha']==digest(ROOT/f'weights/{arm}-{seed}.npz')
            assert set(meta['by_depth'])==set('0123') and sum(meta['by_depth'].values())==meta['steps']*meta['batch']
    globs=['lnca/*.py','fixtures/*','weights/*','results/fit-*.json','train.py','export.py','protocol.json',
           'configs/*.json','viewer/weights.js','viewer/engine.js','viewer/middle.js','viewer/phrasing.js',
           'viewer/cells.js','eval/worlds.py','eval/archive_worlds.py','eval/protocol.json']
    hashes={p.relative_to(ROOT).as_posix():digest(p) for glob in globs for p in sorted(ROOT.glob(glob))}
    path=ROOT/'freeze.json'
    if initialize and not path.exists():write(path,hashes)
    frozen=json.loads(path.read_bytes())
    changed=[p for p in hashes.keys()|frozen.keys() if hashes.get(p)!=frozen.get(p)]
    if changed:raise ValueError('Frozen input mismatch '+str(changed))
    print('Verified',len(frozen),'model and evaluation inputs',digest(path),flush=True)
    return cfg

if __name__=='__main__':verify('--initialize' in sys.argv)
