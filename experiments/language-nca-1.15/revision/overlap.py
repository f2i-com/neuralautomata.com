"""Compare complete normalized messages with the six generated training streams."""
import hashlib
from lnca.io import ROOT,write
from .generator import stream as revised
from lnca.tokens import VALUES
from language115 import REG,TOKEN,stream
from eval.continuity114 import read
ALIASES={w.casefold() for w in [*REG,*VALUES]}
def norm(words):
    return ' '.join('x' if w.casefold() in ALIASES else 'a' if w.casefold()=='an' else w.casefold()
                    for w in words if w.isalnum())

def run():
    cfg=read('revision/protocol.json')
    panel=read('second115/panel.json')
    assert len(panel)==len({x['id'] for x in panel})==36
    forms={}
    for x in panel:
        for var in cfg['variants']:
            s=x[var].format(p='Ada',old='Bea',new='Cara',article_old='a',article_new='a')
            forms[x['id']+'/'+var]=norm(TOKEN.findall(s))
    targets=set(forms.values())
    seen=set();runs={}
    for seed in [cfg['default'],*cfg['replicas']]:
        for kind,gen in [('results',stream),('revision',revised)]:
            fit=read(f'{kind}/fit-intent115-{seed}.json')
            sha=hashlib.sha256();hits=set();n=0
            for k,(ops,words,labels,*_) in enumerate(gen('intent',seed),1):
                n+=len(labels)
                sha.update((' '.join(words)+'\n').encode())
                a=norm(words)
                if a in targets:hits.add(a)
                if n>=fit['steps']*fit['batch']:break
            assert k==fit['turns'] and sha.hexdigest()==fit['stream']
            runs[kind+str(seed)]=dict(turns=k,stream=sha.hexdigest(),hits=sorted(key for key,v in forms.items() if v in hits))
            seen.update(hits)
    matches=sorted(key for key,v in forms.items() if v in seen)
    drop={key.split('/')[0] for key in matches}
    return dict(per_run=runs,templates=len(forms),distinct=len(targets),hits=matches,
        clean=[x['id'] for x in panel if x['id'] not in drop])
if __name__=='__main__':
    from .freeze import verify
    verify()
    report=run();write(ROOT/'revision/overlap.json',report)
    print('Matched',len(report['hits']),'clean sets',len(report['clean']))
