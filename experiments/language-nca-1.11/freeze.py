"""Pin the panel, trained parameters, decision rules, scoring and training code."""
import json,sys
from lnca.io import ROOT,digest,write

PIN={'challenge111/panel.json':'991c74a6967b5165fafcd1efa8750ee6519ba57f8160c88f279eef345505ad92',
     'challenge111/README.md':'66d74f0dd5c7b8a935d8456d8223d9318f07197e8d30dd31fa5611c7f643199b'}
PATH=ROOT/'eval/frozen111.json'
def files():
    names=set(PIN)
    for pat in ['lnca/*.py','weights/*','expanded/*','configs/*.json','viewer/*.js','viewer/review/*.js',
                'history17.py','reader*.py','train*.py','writer*.py','reports110.py','dialogue111.py',
                'chat.py','eval/score111.py','eval/protocol111.json','eval/worlds.py','eval/overlap111.py',
                'results/fit111*.json','xdb18.py','freeze.py']:
        names.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(pat) if p.is_file() and p.name!='app.js')
    return {n:digest(ROOT/n) for n in sorted(names)}
def verify():
    if not __debug__:raise RuntimeError('Run with assertions enabled.')
    old=json.loads(PATH.read_bytes())
    now=files()
    for k,h in {**old,**PIN}.items():
        if now.get(k)!=h:raise ValueError('Study input changed '+k)
    assert old==now
if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if PATH.exists():raise FileExistsError(PATH)
        d=files()
        for k,v in PIN.items():assert d[k]==v
        for seed in [11,23,47]:
            assert json.loads((ROOT/f'results/fit111-{seed}.json').read_bytes())['sha']==d[f'weights/later-{seed}.npz']
        write(PATH,d)
    verify()
    print('Study inputs match.')
