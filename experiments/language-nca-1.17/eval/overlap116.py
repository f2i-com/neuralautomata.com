"""Compare complete normalized messages with the six newly generated training streams."""
import hashlib
from lnca.io import ROOT,write
from lnca.tokens import VALUES
from language116 import REG,TOKEN,stream
from .continuity114 import read
ALIASES={w.casefold() for w in [*REG,*VALUES,'Ada','Bea','Cara']}
def norm(words):
    return ' '.join('x' if w.casefold() in ALIASES else 'a' if w.casefold()=='an' else w.casefold()
                    for w in words if w.isalnum())

def run():
    cfg=read('eval/protocol116.json')
    panel=read('challenge116/panel.json')
    assert len(panel)==len({x['id'] for x in panel})==36
    forms={}
    for x in panel:
        for var in cfg['variants']:
            for i,line in enumerate(x[var]):
                s=line.format(p='Ada',old='Bea',new='Cara',article_old='a',article_new='a')
                forms[str(x['id'])+'/'+var+'/'+str(i)]=norm(TOKEN.findall(s))
    targets=set(forms.values())
    seen=set();runs={}
    for seed in [cfg['default'],*cfg['replicas']]:
        for kind in ['open','reply']:
            fit=read(f'results/fit-{kind}116-{seed}.json')
            sha=hashlib.sha256();hits=set();n=0
            for k,(ops,words,labels,*_) in enumerate(stream(kind,seed),1):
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
    # Training never presented a conversation pair to either head.
    paired=[k[:-2] for k,v in forms.items() if k.endswith('/0') and v in seen and forms[k[:-1]+'1'] in seen]
    return dict(both_turns=paired,per_run=runs,templates=len(forms),distinct=len(targets),hits=matches,
        clean=[x['id'] for x in panel if str(x['id']) not in drop])
if __name__=='__main__':
    from freeze import verify
    verify()
    report=run();write(ROOT/'results/overlap116.json',report)
    print('Matched',len(report['hits']),'clean sets',len(report['clean']))
