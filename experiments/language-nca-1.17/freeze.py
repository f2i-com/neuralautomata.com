"""Keep the independent evaluation inputs and learned decisions fixed."""
import json,sys
from lnca.io import ROOT,digest,write
PIN={'challenge116/panel.json':'ab1a6ec829e84105a18013fd5aa896f87b6908600050eecfad33f59e411483dc',
     'challenge116/README.md':'22ed93d73b87033e25a70d7ed2017d9dcb4002aef127e7a6f03471062f83ab27'}
PATH=ROOT/'eval/frozen116.json'
def files():
    names=set(PIN)
    for pat in ['lnca/*.py','weights/*','expanded/*','configs/*.json','viewer/*.js','viewer/review/*.js',
                'viewer/automatic/*.js','routing/*.py','routing/*.npz','history17.py','reader*.py',
                'train*.py','writer*.py','reports110.py','dialogue*.py','language*.py',
                'chat.py','eval/score116.py','eval/protocol116.json','eval/worlds.py','eval/overlap116.py',
                'review113.py','review114.py','viewer/checks/*.js','eval/continuity114.py','revision/*.py','revision/*.npz','review115.py','viewer/context/*.js','viewer/approval/*.js','eval/revised115*','eval/transfer115.json','eval/parity116.cjs','viewer/safety/*.js','eval/continuity116.py','eval/previous*','eval/turns112.json','results/fit-*.json','xdb18.py','freeze.py']:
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
            for kind in ['open','reply']:
                assert json.loads((ROOT/f'results/fit-{kind}116-{seed}.json').read_bytes())['sha']==d[f'weights/{kind}116-{seed}.npz']
        write(PATH,d)
    verify()
    print('Study inputs match.')
