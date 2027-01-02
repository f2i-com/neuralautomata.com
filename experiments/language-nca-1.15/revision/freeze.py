"""Verify the baseline, then the extended training and fresh panel."""
import sys,json
from lnca.io import ROOT,digest,write
from freeze import verify as original
PANEL={'second115/panel.json':'52a278ac0af1ed5587f48f58da9fd0a13470c45fc84401d6d1f02a51f13cb3b5',
       'second115/README.md':'528cc13e7920a01e090bb4da2e1bbe92ad63d6d9d488594a81b2fa9833e070da'}
PATH=ROOT/'revision/frozen.json'
def files():
    names=set(PANEL)
    for pattern in ['revision/*.py','revision/*.npz','revision/protocol.json','revision/fit-*.json',
                    'eval/frozen115.json','eval/speech115.json','viewer/context/*.js']:
        names.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(pattern))
    d={k:digest(ROOT/k) for k in sorted(names)}
    for k,v in PANEL.items():assert d[k]==v,(k,d[k])
    for seed in [11,23,47]:
        assert d[f'revision/intent115-{seed}.npz']==json.loads((ROOT/f'revision/fit-intent115-{seed}.json').read_bytes())['sha']
    return d
def verify():
    original()
    assert json.loads(PATH.read_bytes())==files()
if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if PATH.exists():raise FileExistsError(PATH)
        original()
        write(PATH,files())
    verify()
    print('Both studies match their locked inputs.')
