"""Keep the independent evaluation inputs and learned decisions fixed."""
import json,sys
from lnca.io import ROOT,digest,write
PIN={'challenge113/panel.json':'3453ff95ab59fe2331432b60ef138672d4a9df5cc8966ed47a2bbe93e05529c9',
     'challenge113/README.md':'e630807102129df5cbe22ed2b7370f3078c753fb3e1afcb58d501d6336b2c5bd'}
PATH=ROOT/'eval/frozen113.json'
def files():
    names=set(PIN)
    for pat in ['lnca/*.py','weights/*','expanded/*','configs/*.json','viewer/*.js','viewer/review/*.js',
                'viewer/automatic/*.js','routing/*.py','routing/*.npz','history17.py','reader*.py',
                'train*.py','writer*.py','reports110.py','dialogue*.py','language*.py',
                'chat.py','eval/score113.py','eval/protocol113.json','eval/worlds.py','eval/overlap113.py',
                'results/fit-*.json','xdb18.py','freeze.py']:
        names.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(pat) if p.is_file() and p.name!='app.js')
    return {n:digest(ROOT/n) for n in sorted(names)}
def verify():
    if not __debug__:raise RuntimeError('Run with assertions enabled.')
    old=json.loads(PATH.read_bytes());now=files()
    for k,h in {**old,**PIN}.items():
        if now.get(k)!=h:raise ValueError('Study input changed '+k)
    assert old==now
if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if PATH.exists():raise FileExistsError(PATH)
        d=files()
        for k,v in PIN.items():assert d[k]==v,(k,d[k])
        for seed in [11,23,47]:
            assert json.loads((ROOT/f'results/fit-edit113-{seed}.json').read_bytes())['sha']==d[f'weights/edit113-{seed}.npz']
        write(PATH,d)
    verify()
    print('Study inputs match.')
