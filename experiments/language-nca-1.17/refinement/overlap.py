"""Compare complete normalized messages with the six original streams and three refined reply streams."""
import hashlib
from lnca.io import ROOT,write
from lnca.tokens import VALUES
from language116 import REG,TOKEN,stream
from eval.continuity114 import read
from refinement.generator import stream as refine_stream
ALIASES={w.casefold() for w in [*REG,*VALUES,'Ada','Bea','Cara']}
def norm(words):
    return ' '.join('x' if w.casefold() in ALIASES else 'a' if w.casefold()=='an' else w.casefold()
                    for w in words if w.isalnum())

def run():
    cfg=read('eval/protocol116.json')
    panel=read('challengeB/panel.json')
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
        streams=[('open',stream('open',seed),f'results/fit-open116-{seed}.json'),
                 ('reply',stream('reply',seed),f'results/fit-reply116-{seed}.json'),
                 ('refined',refine_stream('reply',seed),f'refinement/fit-reply-{seed}.json')]
        for kind,examples,path in streams:
            fit=read(path)
            sha=hashlib.sha256();hits=set();n=0
            for k,(ops,words,labels,*_) in enumerate(examples,1):
                n+=len(labels)
                sha.update((' '.join(words)+'\n').encode())
                a=norm(words)
                if a in targets:hits.add(a)
                if n>=fit['steps']*fit['batch']:break
            assert k==fit['turns'] and sha.hexdigest()==fit['stream']
            runs[kind+str(seed)]=dict(turns=k,stream=sha.hexdigest(),hits=sorted(key for key,v in forms.items() if v in hits))
            seen.update(hits)
    assert len(runs)==9 and len(forms)==432
    matches=sorted(key for key,v in forms.items() if v in seen)
    drop={key.split('/')[0] for key in matches}
    # Training never presented a conversation pair to either head.
    paired=[k[:-2] for k,v in forms.items() if k.endswith('/0') and v in seen and forms[k[:-1]+'1'] in seen]
    return dict(both_turns=paired,per_run=runs,templates=len(forms),distinct=len(targets),hits=matches,
        clean=[x['id'] for x in panel if str(x['id']) not in drop])
if __name__=='__main__':
    from refinement.freeze import verify
    verify()
    report=run();write(ROOT/'refinement/overlap.json',report)
    print('Matched',len(report['hits']),'clean sets',len(report['clean']))
