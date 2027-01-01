"""Audit exact normalized message overlap against the actual training streams."""
import json,hashlib
from lnca.io import ROOT,write
from lnca.tokens import VALUES
from dialogue112 import REG,binding,routing
from train18 import TOKEN
def read(name):return json.loads((ROOT/name).read_bytes())
ALIASES={w.casefold() for w in [*REG,*VALUES]}
def norm(words):
    return ' '.join('x' if w.casefold() in ALIASES else w.casefold() for w in words if w.isalnum())

def run():
    cfg=read('eval/protocol112.json')
    panel=read('challenge112/panel.json')
    turns=read('challenge112/turns.json')
    assert len(panel)==len({x['id'] for x in panel})==48 and len(turns)==96
    forms={}
    for x in panel:
        for var in cfg['variants']:
            p,q,v,w='Ada','Bea','Cara','Drew'
            if x['kind']=='subject':q=p
            if x['kind']=='object':w=v
            if x['kind']=='role':q=v
            s=x[var].format(p=p,q=q,v=v,w=w)
            forms[x['id']+'/'+var]=norm(TOKEN.findall(s))
    separate={str(i):norm(TOKEN.findall(x['text'].format(p='Ada',q='Bea'))) for i,x in enumerate(turns)}
    targets=set(forms.values())|set(separate.values())
    seen=set();runs={}
    for seed in [cfg['default'],*cfg['replicas']]:
        for kind,fn in [('route',routing),('bind',binding)]:
            fit=read(f'results/fit-{kind}112-{seed}.json')
            sha=hashlib.sha256();hits=set();n=0
            for k,(ops,words,labels,*_) in enumerate(fn(seed),1):
                n+=len(labels)
                sha.update((' '.join(words)+'\n').encode())
                a=norm(words)
                if a in targets:hits.add(a)
                if n>=fit['steps']*fit['batch']:break
            assert k==fit['turns'] and sha.hexdigest()==fit['stream']
            runs[kind+str(seed)]=dict(turns=k,stream=sha.hexdigest(),
                hits=sorted(key for key,v in forms.items() if v in hits),single=[i for i,v in separate.items() if v in hits])
            seen.update(hits)
    matches=sorted(key for key,v in forms.items() if v in seen)
    drop={key.split('/')[0] for key in matches}
    return dict(per_run=runs,templates=len(forms),distinct=len(set(forms.values())),hits=matches,
        clean=[x['id'] for x in panel if x['id'] not in drop],single=[int(i) for i,v in separate.items() if v in seen])
if __name__=='__main__':
    report=run();write(ROOT/'results/overlap112.json',report)
    print('Follow-up matches',len(report['hits']),'clean sets',len(report['clean']),'standalone matches',len(report['single']))
