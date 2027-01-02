"""Preserve the original study and independently pin follow-up materials."""
import json,sys
import freeze as original
from lnca.io import ROOT,digest,write
PIN={'challengeB/panel.json':'1a4dc3c9ed7b89ef07ec77eb48ae18faefb7c9bef2e7ba4a9f3267005a41fd7b'.lower(),
     'challengeB/README.md':'4872ccad8602fe97bac87dbeb13fe414745938d49673d4e9a8505432fbf9c7b3'}
PATH=ROOT/'refinement/frozen.json'
def files():
    original.verify()
    names=set(PIN)
    for pat in ['eval/frozen116.json','refinement/*.py','refinement/*.npz','refinement/fit-*.json',
                'refinement/parity.cjs','viewer/decision/*.js','chat116.py']:
        names.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(pat) if p.is_file())
    return {k:digest(ROOT/k) for k in sorted(names)}
def verify():
    now=files()
    assert now==json.loads(PATH.read_bytes())
    for k,h in PIN.items():assert now[k]==h
if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if PATH.exists():raise FileExistsError(PATH)
        d=files()
        for k,h in PIN.items():assert d[k]==h,(k,h,d[k])
        for seed in [11,23,47]:
            fit=json.loads((ROOT/f'refinement/fit-reply-{seed}.json').read_bytes())
            assert fit['sha']==d[f'refinement/reply-{seed}.npz']
        write(PATH,d)
    verify()
    print('Both studies fixed.')
