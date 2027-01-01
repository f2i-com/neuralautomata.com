"""Replay the training streams and audit exact normalized follow-up reuse."""
import json,hashlib
from lnca.io import ROOT,write
from lnca.tokens import VALUES
from dialogue111 import stream,REG
from train18 import TOKEN

def read(name):return json.loads((ROOT/name).read_bytes())
def norm(words):
    return ' '.join('x' if w.casefold() in ALIASES else w.casefold() for w in words if w.isalnum())
ALIASES={w.casefold() for w in [*REG,*VALUES]}

def run():
    cfg=read('eval/protocol111.json')
    panel=read('challenge111/panel.json')
    assert len(panel)==len({x['id'] for x in panel})==48
    forms={}
    for x in panel:
        for var in cfg['variants']:
            s=x[var].format(p='Ada',q='Bea',v='Cara',w='Drew')
            forms[x['id']+'/'+var]=norm(TOKEN.findall(s))
    patterns=set(forms.values())
    runs={};seen=set()
    for seed in [cfg['default'],*cfg['replicas']]:
        fit=read(f'results/fit111-{seed}.json')
        sha=hashlib.sha256();hits=set();n=0
        for k,(ops,words,*_) in enumerate(stream(seed),1):
            n+=len(ops)
            sha.update((' '.join(words)+'\n').encode())
            a=norm(words)
            if a in patterns:hits.add(a)
            if n>=fit['steps']*fit['batch']:break
        assert k==fit['turns'] and sha.hexdigest()==fit['stream']
        runs[str(seed)]=dict(turns=k,stream=sha.hexdigest(),hits=sorted(key for key,v in forms.items() if v in hits))
        seen.update(hits)
    matches=sorted(key for key,v in forms.items() if v in seen)
    drop={key.split('/')[0] for key in matches}
    return dict(per_seed=runs,templates=len(forms),distinct=len(patterns),hits=matches,
        clean=[x['id'] for x in panel if x['id'] not in drop])
if __name__=='__main__':
    result=run();write(ROOT/'results/overlap111.json',result)
    print('Exact matches',len(result['hits']),'complete clean sets',len(result['clean']))
