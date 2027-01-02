"""Pin the pre-evaluation code, test panel, checkpoints and all prior inference inputs."""
import json,sys
from lnca.io import ROOT,digest,write
from review_study.benchmark import verify as previous
from .generator import N
HERE=ROOT/'stance'
PATH=HERE/'locked.json'
PIN={'challenge117/panel.json':'600020c7b4e797b9b72770adcb202857ae30d549e29b1a7d60451f141cb673c1',
     'challenge117/README.md':'cb85e516ac149f5461f263eeeced000d87fdbbc7399f6aed28431726a0bfed65'}
def files():
    previous()
    names=set(PIN)|{'chat117.py','review_study/locked.json'}
    for pattern in ['stance/*.py','stance/parity.cjs','stance/*.npz','stance/fit-*.json','viewer/stance/*.js']:
        names.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(pattern))
    return {n:digest(ROOT/n) for n in sorted(names)}
def verify():
    now=files()
    assert now==json.loads(PATH.read_bytes())
    for k,h in PIN.items():assert now[k]==h
    for seed in [11,23,47]:
        fit=json.loads((HERE/f'fit-{seed}.json').read_bytes())
        assert fit['rows']==N==sum(fit['objects'])==sum(fit['intents'])
        assert fit['sha']==now[f'stance/net-{seed}.npz']
if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if PATH.exists():raise FileExistsError(PATH)
        d=files()
        for k,h in PIN.items():assert d[k]==h,(k,d[k],h)
        write(PATH,d)
    verify()
    print('1.17 and prior locks match.')
