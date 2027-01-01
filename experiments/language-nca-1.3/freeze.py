"""Verify the study inputs and selected inference settings."""
import sys,json
from lnca.io import ROOT,digest,write
from syntax13 import DEFAULT,export

def check(init=False):
    cfg=json.loads((ROOT/'protocol.json').read_bytes())
    for k,h in [('panel','panel'),('unsupported','unsupported_sha')]:
        assert digest(ROOT/f'challenge/{k}.json')==cfg[h]
    assert DEFAULT==cfg['selection']
    for arm in cfg['arms']:
        for seed in cfg['seeds']:
            info=json.loads((ROOT/f'results/fit-{arm}-{seed}.json').read_bytes())
            assert digest(ROOT/f'weights/{arm}-{seed}.npz')==info['sha']
            assert set(info['by_depth'])==set('0123') and sum(info['by_depth'].values())==info['steps']*info['batch']
    assert (ROOT/'viewer/syntax.js').read_bytes()==export()
    files=['weights/*','expanded/*','lnca/*.py','fixtures/*','challenge/*','configs/*','train.py','syntax13.py',
           'protocol.json','language.py','variety.py','phrases.py','flex.py','viewer/weights.js','viewer/expanded.js',
           'viewer/syntax.js','viewer/reason.js','viewer/browser.js','viewer/cells.js','results/fit-*.json']
    hashes={p.relative_to(ROOT).as_posix():digest(p) for glob in files for p in sorted(ROOT.glob(glob))}
    path=ROOT/'freeze.json'
    if init and not path.exists():write(path,hashes)
    frozen=json.loads(path.read_bytes())
    diff=[p for p in hashes.keys()|frozen.keys() if hashes.get(p)!=frozen.get(p)]
    if diff:raise ValueError('Input changed '+str(diff))
    print('Verified',len(hashes),'sealed inputs',digest(path),flush=True)
    return cfg
if __name__=='__main__':check('--initialize' in sys.argv)
