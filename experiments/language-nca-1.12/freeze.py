"""Detect drift in the panel, weights, training generator, token encoders and evaluation code."""
import json,sys
from lnca.io import ROOT,digest,write
PIN={'challenge112/panel.json':'4cae0e25f5170ac4fdb34149f4518296becebc8c5e992b9f2d0a398d58193570',
     'challenge112/turns.json':'1ece3dd7edc82b9902e17a8bfca243ba52a66f9a97242180581a6886c2eb22b7',
     'challenge112/README.md':'11a27c1e1eff3c45b4c23a1cfdf8c03ca4a19ebf23c72bbc2a0a8bd0b14dd4df'}
PATH=ROOT/'eval/frozen112.json'
def files():
    names=set(PIN)
    for pat in ['lnca/*.py','weights/*','expanded/*','configs/*.json','viewer/*.js','viewer/review/*.js',
                'history17.py','reader*.py','train*.py','writer*.py','reports110.py','dialogue*.py',
                'chat.py','eval/score112.py','eval/protocol112.json','eval/worlds.py','eval/overlap112.py',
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
        for k,v in PIN.items():assert d[k]==v
        for seed in [11,23,47]:
            for kind in ['route','bind']:
                assert json.loads((ROOT/f'results/fit-{kind}112-{seed}.json').read_bytes())['sha']==d[f'weights/{kind}112-{seed}.npz']
        write(PATH,d)
    verify()
    print('Study inputs match.')
