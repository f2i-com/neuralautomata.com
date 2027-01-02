"""Keep the independent evaluation inputs and learned decisions fixed."""
import json,sys
from lnca.io import ROOT,digest,write
PIN={'challenge115/panel.json':'02a4d6533771604a967be6dc05df675ab0eb2bca50d308dd71ada860ba26061e',
     'challenge115/README.md':'d707498d373949b11e9806dc92fbc9240120f9006854fdde0462f98d4adb4222'}
PATH=ROOT/'eval/frozen115.json'
def files():
    names=set(PIN)
    for pat in ['lnca/*.py','weights/*','expanded/*','configs/*.json','viewer/*.js','viewer/review/*.js',
                'viewer/automatic/*.js','routing/*.py','routing/*.npz','history17.py','reader*.py',
                'train*.py','writer*.py','reports110.py','dialogue*.py','language*.py',
                'chat.py','eval/score115.py','eval/protocol115.json','eval/worlds.py','eval/overlap115.py',
                'review113.py','review114.py','viewer/checks/*.js','eval/continuity114.py','eval/fresh114.json','viewer/safety/*.js','eval/continuity115.py','eval/previous*','eval/turns112.json','results/fit-*.json','xdb18.py','freeze.py']:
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
            for kind in ['intent']:
                assert json.loads((ROOT/f'results/fit-{kind}115-{seed}.json').read_bytes())['sha']==d[f'weights/{kind}115-{seed}.npz']
        write(PATH,d)
    verify()
    print('Study inputs match.')
