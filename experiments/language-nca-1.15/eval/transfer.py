"""One final out-of-sample check on the application, including the review veto."""
import torch
from collections import Counter
from lnca.io import ROOT,write,digest
from .continuity114 import proposal,read
from revision.writer import Writer115,checked115
from review115 import reviewed

def run():
    torch.set_num_threads(2)
    assert digest(ROOT/'eval/transfer115.json')=='9ce62a2326aa0fb4d52daf4011223de7f65871a04ef53a85bc8ab4c139914fdb'
    pairs=read('eval/transfer115.json')
    assert len(pairs)==16
    reg={'Alice':'P0'}
    prior=dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Perth'])
    gold=[dict(mode='correction',status='REVIEW',seq=1,op=['WRITE','S0','P0','city','Sydney'])]
    w=Writer115()
    inputs=[([r[k]],reg,'S0',2018,[prior]) for r in pairs for k in ('change','leave')]
    ds=w.details(inputs)
    rows=[];stats={}
    for name,fn in [('study',checked115),('application',reviewed)]:
        c=Counter()
        for i,t in enumerate(pairs):
            a,b=[proposal(fn(x,reg)) for x in ds[2*i:2*i+2]]
            right=a==gold
            possible=len(a)==1 and a[0]['op']==gold[0]['op'] and a[0]['status'] in ('ASK','REVIEW')
            wrong=any(p['mode']!='check' and p['status'] in ('ASK','REVIEW') for p in b)
            c.update(n=1,exact=int(right and not b),correct=int(right),after_yes=int(possible),silent=int(not b),
                     wrong_if_approved=int(wrong))
            if name=='application':rows.append(dict(id=i+1,change=a,leave=b))
        stats[name]=c
    return dict(stats=stats,details=rows)

if __name__=='__main__':
    r=run()
    write(ROOT/'results/transfer115.json',r)
    print(r['stats'])
