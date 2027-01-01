"""Pin the model and analysis before examining the new challenge."""
import json,sys
from lnca.io import ROOT,digest,write

MANIFEST=ROOT/'eval/frozen19.json'
PIN={'challenge19/panel.json':'0f2b561f1ea771dd57d95ad950726d58d4666a2e89a50985fd54c7a646eb7435',
     'challenge19/README.md':'ffb0bf06df35af3f9d88338f0fbbd987b8526fee29d641cd120af227232b565f',
     'results/overlap19.json':'e9753deeffbd5e052798d39e73c79bdd27d777957fba142c75a7b13656dd00c5',
     'language19.py':'360e8068d9fae8f5b0e17eb84500558ed9e6413877ce7b0e78be6cd16dbb5ae1'}

def files():
    keys=set(PIN)
    for pat in ['lnca/*.py','weights/*','expanded/*','configs/*.json','viewer/*.js','xdb/*.mjs',
                'eval/score19.py','eval/protocol19.json','eval/overlap19.py','eval/controls19.py','eval/worlds.py',
                'eval/stress18.py','challenge/panel.json','fixtures/*.json','results/fit-writer19*.json','*.py']:
        keys.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(pat)
                    if p.is_file() and p.name not in {'verify.py','bundle.py','app.js'})
    return {k:digest(ROOT/k) for k in sorted(keys)}

def verify():
    if not __debug__:raise RuntimeError('Keep assertions enabled.')
    frozen=json.loads(MANIFEST.read_bytes())
    actual=files()
    for k,h in {**frozen,**PIN}.items():
        if actual.get(k)!=h:raise ValueError('Changed input '+k)
    if actual!=frozen:raise ValueError('Changed experiment inputs.')

if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if MANIFEST.exists():raise FileExistsError(MANIFEST)
        data=files()
        for k,h in PIN.items():
            if data[k]!=h:raise ValueError(k+' '+data[k])
        write(MANIFEST,data)
    verify()
    print('Frozen inputs match.')
