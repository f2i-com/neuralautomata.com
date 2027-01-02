"""Replay address-focused training and check for shared complete utterances."""
import json,hashlib
from lnca.io import ROOT,write
from lnca.tokens import VALUES
from language113 import stream,REG,TOKEN
def read(name):return json.loads((ROOT/name).read_bytes())
ALIASES={w.casefold() for w in [*REG,*VALUES]}
def norm(words):
    return ' '.join('x' if w.casefold() in ALIASES else 'a' if w.casefold()=='an' else w.casefold() for w in words if w.isalnum())

def run():
    cfg=read('eval/protocol113.json')
    panel=read('challenge113/panel.json')
    assert len(panel)==len({x['id'] for x in panel})==48
    forms={}
    for x in panel:
        for var in cfg['variants']:
            s=x[var].format(p='Ada',old='Bea',new='Cara',article_old='a',article_new='a')
            forms[x['id']+'/'+var]=norm(TOKEN.findall(s))
    targets=set(forms.values())
    seen=set();runs={}
    for seed in [cfg['default'],*cfg['replicas']]:
        fit=read(f'results/fit-edit113-{seed}.json')
        sha=hashlib.sha256();hits=set();n=0
        for k,(ops,words,labels,*_) in enumerate(stream(seed),1):
            n+=len(labels)
            sha.update((' '.join(words)+'\n').encode())
            a=norm(words)
            if a in targets:hits.add(a)
            if n>=fit['steps']*fit['batch']:break
        assert k==fit['turns'] and sha.hexdigest()==fit['stream']
        runs[str(seed)]=dict(turns=k,stream=sha.hexdigest(),hits=sorted(key for key,v in forms.items() if v in hits))
        seen.update(hits)
    matches=sorted(key for key,v in forms.items() if v in seen)
    drop={key.split('/')[0] for key in matches}
    return dict(per_run=runs,templates=len(forms),distinct=len(targets),hits=matches,
        clean=[x['id'] for x in panel if x['id'] not in drop])
if __name__=='__main__':
    report=run();write(ROOT/'results/overlap113.json',report)
    print('Follow-up matches',len(report['hits']),'clean sets',len(report['clean']))
