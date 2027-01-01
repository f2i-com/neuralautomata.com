"""Seal the selected models and source inputs before scoring."""
import sys,json
from lnca.io import ROOT,write,digest
from policy14 import GATE,ORDER,THRESHOLD,export

def check(initialize=False,replication=True):
    cfg=json.loads((ROOT/'protocol.json').read_bytes())
    assert cfg['selection']==[ORDER,GATE,THRESHOLD]
    for name,h in cfg['challenge'].items():assert digest(ROOT/'challenge'/name)==h
    for name in cfg['arms']:
        for seed in cfg['seeds']:
            key=f'{name}-{seed}'
            fit=json.loads((ROOT/f'results/fit-{key}.json').read_bytes())
            assert digest(ROOT/f'weights/{key}.npz')==fit['sha']
    assert export()==(ROOT/'viewer/learned.js').read_bytes()
    include=['weights/*','expanded/*','lnca/*.py','fixtures/*','fixtures/v13/*','configs/*','challenge/*',
             'flex.py','syntax13.py','net14.py','policy14.py','tasks14.py','train14.py','chat.py','protocol.json',
             'language.py','phrases.py','variety.py','results/fit-*.json','eval/score.py','eval/worlds.py',
             'eval/protocol.json','eval/archive_worlds.py']+['viewer/'+k+'.js' for k in
             ('weights','expanded','cells','syntax','browser','reason','learned','policy')]
    manifest={p.relative_to(ROOT).as_posix():digest(p) for k in include for p in sorted(ROOT.glob(k)) if p.is_file()}
    seal=ROOT/'freeze.json'
    if initialize and not seal.exists():write(seal,manifest)
    expected=json.loads(seal.read_bytes())
    changed=[k for k in set(manifest)|set(expected) if manifest.get(k)!=expected.get(k)]
    if changed:raise ValueError(str(changed))
    print('Checked',len(expected),'frozen inputs',digest(seal),flush=True)
    # The second panel is pinned separately from the final model selection.
    if not initialize and replication:
        second=json.loads((ROOT/'replication-seal.json').read_bytes())
        assert second['model']==digest(seal)
        for k,h in second['files'].items():assert digest(ROOT/'replication'/k)==h
    return cfg

if __name__=='__main__':check('--initialize' in sys.argv)
