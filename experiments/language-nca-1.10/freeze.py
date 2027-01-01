"""Record inputs to the independent two-claim challenge and prevent accidental drift."""
import json,sys
from lnca.io import ROOT,write,digest
PIN={'challenge110/panel.json':'20b1e39b714e23fc9d1442dc4d649229d8e9992aab49737483eca72f798aed9a',
     'challenge110/README.md':'a42ae4db682e7f537145e77ae7fd03446d450470b1d05ea7a9d64e2d6de409d6'}
MANIFEST=ROOT/'eval/frozen110.json'
def files():
    names=set(PIN)
    for pat in ['lnca/*.py','weights/*','expanded/*','configs/*.json','viewer/*.js','viewer/review/*.js',
                'chat.py','history17.py','reader*.py','train*.py','writer*.py','language*.py','reports110.py',
                'eval/score110.py','eval/localize110.py','eval/protocol110.json','eval/worlds.py','eval/overlap110.py',
                'results/overlap110.json','results/fit-writer110*.json','xdb18.py','freeze.py']:
        names.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(pat) if p.is_file() and p.name!='app.js')
    return {n:digest(ROOT/n) for n in sorted(names)}
def verify():
    if not __debug__:raise RuntimeError('Assertions must be enabled.')
    snapshot=json.loads(MANIFEST.read_bytes())
    now=files()
    for n,h in {**snapshot,**PIN}.items():
        if now.get(n)!=h:raise ValueError('Changed input '+n)
    if snapshot!=now:raise ValueError('New input files')
if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if MANIFEST.exists():raise FileExistsError(MANIFEST)
        now=files()
        for n,h in PIN.items():assert now[n]==h,n
        overlap=json.loads((ROOT/'results/overlap110.json').read_bytes())
        for seed in [11,23,47]:
            fit=json.loads((ROOT/f'results/fit-writer110-{seed}.json').read_bytes())
            assert fit['reports']==overlap['per_seed'][str(seed)]['training_reports']
            assert now[f'weights/writer110-{seed}.npz']==fit['sha']
        write(MANIFEST,now)
    verify()
    print('Study inputs match.')
