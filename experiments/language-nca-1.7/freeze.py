"""Pin model selection, source inputs and independent question hashes."""
import json,sys
from lnca.io import ROOT,digest,write
from reader17 import ROLE,GATE,SELECT,CUTOFF,export

def check(initialize=False):
    cfg=json.loads((ROOT/'protocol.json').read_bytes())
    assert cfg['selection']==[ROLE,GATE,SELECT,CUTOFF]
    for k,h in cfg['challenge'].items():assert digest(ROOT/'challenge'/k)==h
    for arm in cfg['arms']:
        for seed in cfg['seeds']:
            key=f'{arm}-{seed}'
            fit=json.loads((ROOT/f'results/fit-{key}.json').read_bytes())
            assert digest(ROOT/f'weights/{key}.npz')==fit['sha']
    assert export()==(ROOT/'viewer/heads17.js').read_bytes()
    include=['weights/*','expanded/*','lnca/*.py','fixtures/*','fixtures/v13/*','fixtures/v14/*','fixtures/v15/*','fixtures/v16/*','history17.py','wording17.py','reader17.py','train17.py','train16.py','gate16.py','reader16.py','wording16.py','configs/*','challenge/*',
             'flex.py','syntax13.py','net14.py','policy14.py','tasks14.py','chat.py','protocol.json',
             'language.py','phrases.py','variety.py','clauses.py','reader15.py','contrast.py','gate15.py','roles15.py',
             'results/fit-*.json','eval/score.py','eval/browser17.cjs','eval/worlds.py','eval/protocol.json','eval/archive_worlds.py']+['viewer/'+k+'.js' for k in
             ('weights','expanded','cells','syntax','browser','reason','learned','policy','heads15','reader15','heads16','reader16','heads17','reader17')]
    files={p.relative_to(ROOT).as_posix():digest(p) for k in include for p in sorted(ROOT.glob(k)) if p.is_file()}
    seal=ROOT/'freeze.json'
    if initialize and not seal.exists():write(seal,files)
    expected=json.loads(seal.read_bytes())
    changed=[k for k in set(files)|set(expected) if files.get(k)!=expected.get(k)]
    if changed:raise ValueError(str(changed))
    print('Checked',len(expected),'frozen inputs',digest(seal),flush=True)
    return cfg

if __name__=='__main__':check('--initialize' in sys.argv)
